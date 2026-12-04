import { NextRequest, NextResponse } from 'next/server';
import {
  setSubscription,
  setEmailToUser,
  getSubscription,
  claimPaymentSignature,
  releasePaymentSignature,
} from '@/lib/redis';
import {
  PLAN_PRICING,
  isPlanId,
  TREASURY_ADDRESS,
  USDC_MINT,
  getSolPriceUsd,
  usdToLamports,
  usdToUsdcBaseUnits,
  SOL_UNDERPAY_TOLERANCE,
  USDC_UNDERPAY_TOLERANCE,
  type Currency,
} from '@/lib/solana-pay';

export const dynamic = 'force-dynamic';

const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com';

async function rpc(method: string, params: unknown[]) {
  const res = await fetch(RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    cache: 'no-store',
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message ?? 'RPC error');
  return json.result;
}

/** Fetch a confirmed/finalized transaction, retrying while it propagates. */
async function getTransaction(signature: string) {
  for (let i = 0; i < 6; i++) {
    const tx = await rpc('getTransaction', [
      signature,
      { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' },
    ]);
    if (tx) return tx;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}

interface TokenBalance {
  accountIndex: number;
  owner?: string;
  mint?: string;
  uiTokenAmount?: { amount?: string };
}
interface ParsedTx {
  transaction?: { message?: { accountKeys?: (string | { pubkey: string })[] } };
  meta?: {
    err?: unknown;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: TokenBalance[];
    postTokenBalances?: TokenBalance[];
  };
}

function accountKeyStrings(tx: ParsedTx): string[] {
  return (tx?.transaction?.message?.accountKeys ?? []).map((k) =>
    typeof k === 'string' ? k : k.pubkey
  );
}

/** Lamports credited to the treasury in this tx (post - pre on the treasury account). */
function solCreditedToTreasury(tx: ParsedTx): number {
  const keys = accountKeyStrings(tx);
  const idx = keys.findIndex((k) => k === TREASURY_ADDRESS);
  if (idx < 0) return 0;
  const pre = tx?.meta?.preBalances?.[idx] ?? 0;
  const post = tx?.meta?.postBalances?.[idx] ?? 0;
  return post - pre;
}

/** USDC base units credited to the treasury (sum of token-balance deltas it owns). */
function usdcCreditedToTreasury(tx: ParsedTx): number {
  const pre = tx?.meta?.preTokenBalances ?? [];
  const post = tx?.meta?.postTokenBalances ?? [];
  let credited = 0;
  for (const p of post) {
    if (p.owner !== TREASURY_ADDRESS || p.mint !== USDC_MINT) continue;
    const before = pre.find((b) => b.accountIndex === p.accountIndex);
    const postAmt = Number(p.uiTokenAmount?.amount ?? 0);
    const preAmt = Number(before?.uiTokenAmount?.amount ?? 0);
    credited += postAmt - preAmt;
  }
  return credited;
}

// POST /api/subscription/solana-verify
// Body: { signature, userId, plan, currency, email? }
export async function POST(req: NextRequest) {
  let claimed: string | null = null;
  try {
    const { signature, userId, plan, currency, email } = await req.json();

    if (!signature || !userId || !plan || !currency) {
      return NextResponse.json({ error: 'Missing signature, userId, plan, or currency' }, { status: 400 });
    }
    if (!isPlanId(plan)) {
      return NextResponse.json({ error: 'Invalid plan' }, { status: 400 });
    }
    if (currency !== 'SOL' && currency !== 'USDC') {
      return NextResponse.json({ error: 'Invalid currency' }, { status: 400 });
    }
    if (!TREASURY_ADDRESS) {
      return NextResponse.json({ error: 'Treasury not configured' }, { status: 503 });
    }

    // Idempotency: claim the signature before crediting any plan.
    const won = await claimPaymentSignature(signature, userId);
    if (!won) {
      return NextResponse.json({ error: 'This payment has already been used' }, { status: 409 });
    }
    claimed = signature;

    const tx = await getTransaction(signature);
    if (!tx) {
      await releasePaymentSignature(signature);
      claimed = null;
      return NextResponse.json({ error: 'Transaction not found yet — try again in a moment' }, { status: 404 });
    }
    if (tx.meta?.err) {
      await releasePaymentSignature(signature);
      claimed = null;
      return NextResponse.json({ error: 'On-chain transaction failed' }, { status: 400 });
    }

    const pricing = PLAN_PRICING[plan];
    const cur = currency as Currency;

    // Recompute the required amount server-side from live price — never trust the client.
    let credited: number;
    let required: number;
    if (cur === 'SOL') {
      const solPriceUsd = await getSolPriceUsd();
      if (solPriceUsd <= 0) {
        await releasePaymentSignature(signature);
        claimed = null;
        return NextResponse.json({ error: 'Live SOL price unavailable' }, { status: 503 });
      }
      required = Math.floor(usdToLamports(pricing.usd, solPriceUsd) * (1 - SOL_UNDERPAY_TOLERANCE));
      credited = solCreditedToTreasury(tx);
    } else {
      required = Math.floor(usdToUsdcBaseUnits(pricing.usd) * (1 - USDC_UNDERPAY_TOLERANCE));
      credited = usdcCreditedToTreasury(tx);
    }

    if (credited < required) {
      await releasePaymentSignature(signature);
      claimed = null;
      return NextResponse.json(
        { error: 'Underpayment', detail: `Credited ${credited}, required ${required} (${cur} base units)` },
        { status: 400 }
      );
    }

    const payer = accountKeyStrings(tx)[0] ?? '';
    const now = Date.now();
    const existing = await getSubscription(userId);
    // Stack duration if the user already has time left (e.g. renewing early).
    const base = existing?.expiresAt && existing.expiresAt > now ? existing.expiresAt : now;
    const expiresAt = base + pricing.durationDays * 24 * 60 * 60 * 1000;

    const subscription = {
      ...(existing ?? {}),
      plan: pricing.plan,
      planCode: plan,
      customerCode: existing?.customerCode ?? '',
      subscriptionCode: existing?.subscriptionCode ?? '',
      email: email ?? existing?.email ?? '',
      createdAt: existing?.createdAt ?? now,
      paymentMethod: 'solana' as const,
      currency: cur,
      amount: credited,
      txSignature: signature,
      payer,
      expiresAt,
    };

    await setSubscription(userId, subscription);
    if (subscription.email) await setEmailToUser(subscription.email, userId);

    return NextResponse.json({ plan: pricing.plan, expiresAt, signature });
  } catch (err) {
    if (claimed) await releasePaymentSignature(claimed).catch(() => {});
    console.error('solana-verify', err);
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 });
  }
}
