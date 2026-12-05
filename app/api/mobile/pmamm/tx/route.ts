import { NextResponse } from 'next/server';
import { buildTrade, type Action } from '@/lib/pmamm/mobile';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** { wallet, market, action } → an unsigned devnet transaction for the phone's wallet to sign. */
export async function POST(req: Request) {
  const { wallet, market, action } = (await req.json().catch(() => ({}))) as { wallet?: string; market?: string; action?: Action };
  if (!wallet || !market || !action) return NextResponse.json({ error: 'wallet, market and action required' }, { status: 400 });
  try {
    return NextResponse.json(await buildTrade(wallet, market, action));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'could not build trade' }, { status: 400 });
  }
}
