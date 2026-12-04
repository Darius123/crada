// Solana-native subscription checkout — shared config + helpers.
// Pay for Crada Pro/Max directly in SOL or USDC-on-Solana to the Crada treasury,
// verified on-chain server-side. Complements the Lemon Squeezy (card) path.

import type { Plan } from './redis';

// CAIP-2 / cluster constants
export const SOLANA_MAINNET_GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'; // mainnet USDC
export const USDC_DECIMALS = 6;
export const LAMPORTS_PER_SOL = 1_000_000_000;

// Crada's treasury wallet — receives subscription payments.
// Set NEXT_PUBLIC_CRADA_TREASURY in env (a real Solana wallet you control).
export const TREASURY_ADDRESS = process.env.NEXT_PUBLIC_CRADA_TREASURY ?? '';

export type PlanId = 'pro-monthly' | 'pro-annual' | 'max-monthly' | 'max-annual';
export type Currency = 'SOL' | 'USDC';

export interface PlanPricing {
  plan: Plan;
  billing: 'monthly' | 'annual';
  usd: number;
  /** Access duration in days granted by a single on-chain payment. */
  durationDays: number;
}

// USD prices mirror app/pricing/page.tsx. A crypto payment is a one-time purchase
// that grants access for the billing period (30 / 365 days).
export const PLAN_PRICING: Record<PlanId, PlanPricing> = {
  'pro-monthly': { plan: 'pro', billing: 'monthly', usd: 9.99, durationDays: 30 },
  'pro-annual': { plan: 'pro', billing: 'annual', usd: 99.9, durationDays: 365 },
  'max-monthly': { plan: 'max', billing: 'monthly', usd: 24.99, durationDays: 30 },
  'max-annual': { plan: 'max', billing: 'annual', usd: 249.9, durationDays: 365 },
};

export function isPlanId(v: string): v is PlanId {
  return v === 'pro-monthly' || v === 'pro-annual' || v === 'max-monthly' || v === 'max-annual';
}

// Tolerance for the on-chain amount vs. the quoted amount.
// SOL: price drifts between quote and confirmation, so allow a small shortfall.
// USDC: a stablecoin, so require essentially the full amount.
export const SOL_UNDERPAY_TOLERANCE = 0.03; // accept >= 97% of quoted lamports
export const USDC_UNDERPAY_TOLERANCE = 0.005; // accept >= 99.5% of quoted USDC

/** Live SOL/USD price via Jupiter (same source the signals feed uses). */
export async function getSolPriceUsd(): Promise<number> {
  try {
    const res = await fetch(
      'https://api.jup.ag/swap/v1/quote?inputMint=So11111111111111111111111111111111111111112&outputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=1000000000&slippageBps=50',
      {
        cache: 'no-store',
        headers: process.env.JUPITER_API_KEY
          ? { Authorization: `Bearer ${process.env.JUPITER_API_KEY}` }
          : undefined,
      }
    );
    if (!res.ok) throw new Error(`Jupiter ${res.status}`);
    const data = await res.json();
    // outAmount is USDC (6 decimals) received for 1 SOL.
    const out = Number(data?.outAmount);
    if (!out || Number.isNaN(out)) throw new Error('No outAmount');
    return out / 10 ** USDC_DECIMALS;
  } catch {
    return 0;
  }
}

/** Lamports required for a given USD amount at a given SOL price, rounded up. */
export function usdToLamports(usd: number, solPriceUsd: number): number {
  if (solPriceUsd <= 0) return 0;
  return Math.ceil((usd / solPriceUsd) * LAMPORTS_PER_SOL);
}

/** Base-unit USDC for a given USD amount (USDC ≈ USD), rounded up. */
export function usdToUsdcBaseUnits(usd: number): number {
  return Math.ceil(usd * 10 ** USDC_DECIMALS);
}
