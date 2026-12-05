/**
 * pm-AMM trading for the Crada Android app. The server builds each transaction (the same instructions as
 * the SDK's send.* helpers), the phone signs it with its own wallet (Seed Vault on Seeker, or any MWA wallet),
 * and the server submits the signed bytes. The server never holds the user's key.
 */
import { ComputeBudgetProgram, PublicKey, Transaction, type TransactionInstruction } from '@solana/web3.js';
import { createAssociatedTokenAccountInstruction, getAssociatedTokenAddressSync } from '@solana/spl-token';
import { PROTOCOL_DAO, deriveNoMint, deriveYesMint, type SwapDirection } from '@pm-amm/sdk';
import { marketState, minOutput, quoteSwap } from './helpers';
import { fundBurner, getBalances } from './burner';
import { PM_USDC, PROGRAM_ID, dripGas, pmConnection, pmReadClient } from './server';

export type Action = { kind: 'buy'; side: 'yes' | 'no'; usdc: number } | { kind: 'sell'; side: 'yes' | 'no'; shares: number } | { kind: 'claim' };

async function ataIx(payer: PublicKey, owner: PublicKey, mint: PublicKey, offCurve = false): Promise<TransactionInstruction | null> {
  const ata = getAssociatedTokenAddressSync(mint, owner, offCurve);
  return (await pmConnection().getAccountInfo(ata)) ? null : createAssociatedTokenAccountInstruction(payer, ata, owner, mint);
}

export async function buildTrade(wallet: string, marketAddr: string, a: Action) {
  const signer = new PublicKey(wallet);
  const market = new PublicKey(marketAddr);
  const client = pmReadClient();
  const m = await client.fetchMarket(market);
  if (!m) throw new Error('market not found');
  const mint = m.collateralMint as PublicKey;
  const pre: (TransactionInstruction | null)[] = await Promise.all([ataIx(signer, signer, m.yesMint as PublicKey), ataIx(signer, signer, m.noMint as PublicKey), ataIx(signer, signer, mint)]);
  let ix: TransactionInstruction;
  let quote: { out: number; price?: number } | null = null;
  if (a.kind === 'claim') {
    ix = await client.ix.claimWinnings({ signer, market, collateralMint: mint });
  } else {
    if (m.resolved) throw new Error('market is resolved');
    const dir: SwapDirection = a.kind === 'buy' ? (a.side === 'yes' ? 'usdcToYes' : 'usdcToNo') : a.side === 'yes' ? 'yesToUsdc' : 'noToUsdc';
    const raw = Math.floor((a.kind === 'buy' ? a.usdc : a.shares) * 1e6);
    if (!(raw > 0)) throw new Error('amount must be positive');
    const q = quoteSwap(m, dir, raw);
    quote = { out: q.out / 1e6 };
    pre.push(await ataIx(signer, PROTOCOL_DAO, mint, true));
    if (!(m.authority as PublicKey).equals(signer)) pre.push(await ataIx(signer, m.authority as PublicKey, mint, true));
    ix = await client.ix.swap({ signer, market, direction: dir, amountIn: raw, minOutput: minOutput(q), creatorAuthority: m.authority as PublicKey, collateralMint: mint });
  }
  const tx = new Transaction();
  tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), ...pre.filter((x): x is TransactionInstruction => !!x), ix);
  tx.feePayer = signer;
  const { blockhash, lastValidBlockHeight } = await pmConnection().getLatestBlockhash('confirmed');
  tx.recentBlockhash = blockhash;
  return { tx: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64'), lastValidBlockHeight, quote, price: marketState(m).price };
}

export async function submitSigned(signedB64: string) {
  const conn = pmConnection();
  const raw = Buffer.from(signedB64, 'base64');
  const sig = await conn.sendRawTransaction(raw, { skipPreflight: false, maxRetries: 3 });
  const bh = await conn.getLatestBlockhash('confirmed');
  const res = await conn.confirmTransaction({ signature: sig, ...bh }, 'confirmed');
  if (res.value.err) throw new Error(`transaction failed: ${JSON.stringify(res.value.err)}`);
  return sig;
}

/** Test USDC + SOL balances, and YES/NO shares held in each given market. */
export async function walletState(wallet: string, marketAddrs: string[]) {
  const owner = new PublicKey(wallet);
  const conn = pmConnection();
  const [bal, toks] = await Promise.all([
    getBalances(conn, owner),
    conn.getParsedTokenAccountsByOwner(owner, { programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') }),
  ]);
  const held = new Map<string, number>();
  for (const t of toks.value) {
    const info = (t.account.data as { parsed: { info: { mint: string; tokenAmount: { uiAmount: number | null } } } }).parsed.info;
    held.set(info.mint, (held.get(info.mint) ?? 0) + (info.tokenAmount.uiAmount ?? 0));
  }
  const positions = marketAddrs
    .map((a) => {
      const pk = new PublicKey(a);
      return { market: a, yes: held.get(deriveYesMint(PROGRAM_ID, pk).toBase58()) ?? 0, no: held.get(deriveNoMint(PROGRAM_ID, pk).toBase58()) ?? 0 };
    })
    .filter((p): p is { market: string; yes: number; no: number } => !!p && (p.yes > 0.000001 || p.no > 0.000001));
  return { sol: bal.sol, usdc: bal.usdc, usdcMint: PM_USDC.toBase58(), positions };
}

/** Test USDC from the pm-AMM faucet, plus a little devnet SOL for fees from Crada's builder wallet. */
export async function fundWallet(wallet: string) {
  const owner = new PublicKey(wallet);
  const usdc = await fundBurner(pmConnection(), owner);
  const bal = await getBalances(pmConnection(), owner);
  const gas = bal.sol < 0.01 ? await dripGas(wallet).catch((e: unknown) => ({ error: e instanceof Error ? e.message : 'gas failed' })) : null;
  return { usdc, gas, balances: await getBalances(pmConnection(), owner) };
}

/** Exact output for a buy or sell right now (program math, fee included), without a wallet. */
export async function quoteTrade(marketAddr: string, side: 'yes' | 'no', kind: 'buy' | 'sell', amount: number) {
  const m = await pmReadClient().fetchMarket(new PublicKey(marketAddr));
  if (!m) throw new Error('market not found');
  const dir: SwapDirection = kind === 'buy' ? (side === 'yes' ? 'usdcToYes' : 'usdcToNo') : side === 'yes' ? 'yesToUsdc' : 'noToUsdc';
  const q = quoteSwap(m, dir, Math.floor(amount * 1e6));
  return { out: q.out / 1e6, price: marketState(m).price };
}
