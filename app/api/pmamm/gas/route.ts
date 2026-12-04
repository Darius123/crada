import { NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { dripGas } from '@/lib/pmamm/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Top up a visitor's devnet test wallet with a little SOL for network fees (devnet only). */
export async function POST(req: Request) {
  const { wallet } = await req.json().catch(() => ({})) as { wallet?: string };
  try { new PublicKey(wallet ?? ''); } catch { return NextResponse.json({ error: 'bad wallet' }, { status: 400 }); }
  try {
    return NextResponse.json(await dripGas(wallet!));
  } catch (e) {
    return NextResponse.json({ sent: false, error: e instanceof Error ? e.message : 'failed' }, { status: 500 });
  }
}
