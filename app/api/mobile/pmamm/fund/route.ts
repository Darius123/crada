import { NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { fundWallet } from '@/lib/pmamm/mobile';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Free devnet test USDC + a little SOL from the pm-AMM faucet (1 claim per wallet per hour). */
export async function POST(req: Request) {
  const { wallet } = (await req.json().catch(() => ({}))) as { wallet?: string };
  try { new PublicKey(wallet ?? ''); } catch { return NextResponse.json({ error: 'bad wallet' }, { status: 400 }); }
  return NextResponse.json(await fundWallet(wallet!));
}
