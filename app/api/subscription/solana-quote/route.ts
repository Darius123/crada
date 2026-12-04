import { NextRequest, NextResponse } from 'next/server';
import {
  PLAN_PRICING,
  isPlanId,
  TREASURY_ADDRESS,
  USDC_MINT,
  getSolPriceUsd,
  usdToLamports,
  usdToUsdcBaseUnits,
} from '@/lib/solana-pay';

export const dynamic = 'force-dynamic';

// GET /api/subscription/solana-quote?plan=pro-monthly
// Returns the exact SOL + USDC amounts to send to the treasury for a plan.
export async function GET(req: NextRequest) {
  const plan = req.nextUrl.searchParams.get('plan') ?? '';

  if (!isPlanId(plan)) {
    return NextResponse.json({ error: 'Invalid plan' }, { status: 400 });
  }
  if (!TREASURY_ADDRESS) {
    return NextResponse.json({ error: 'Treasury not configured' }, { status: 503 });
  }

  const pricing = PLAN_PRICING[plan];
  const solPriceUsd = await getSolPriceUsd();
  if (solPriceUsd <= 0) {
    return NextResponse.json({ error: 'Live SOL price unavailable' }, { status: 503 });
  }

  const lamports = usdToLamports(pricing.usd, solPriceUsd);
  const usdcBaseUnits = usdToUsdcBaseUnits(pricing.usd);

  return NextResponse.json({
    plan,
    tier: pricing.plan,
    billing: pricing.billing,
    usd: pricing.usd,
    durationDays: pricing.durationDays,
    treasury: TREASURY_ADDRESS,
    usdcMint: USDC_MINT,
    solPriceUsd,
    sol: {
      lamports,
      amount: lamports / 1_000_000_000,
    },
    usdc: {
      baseUnits: usdcBaseUnits,
      amount: usdcBaseUnits / 1_000_000,
    },
    // Echoed back so the verify step knows the price the user actually saw.
    quotedAt: Date.now(),
  });
}
