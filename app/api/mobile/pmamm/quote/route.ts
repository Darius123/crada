import { NextRequest, NextResponse } from 'next/server';
import { quoteTrade } from '@/lib/pmamm/mobile';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** ?market=&side=yes|no&kind=buy|sell&amount= → exact shares (buy) or USDC (sell) out. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const side = p.get('side') === 'no' ? 'no' : 'yes';
  const kind = p.get('kind') === 'sell' ? 'sell' : 'buy';
  const amount = Number(p.get('amount'));
  if (!p.get('market') || !(amount > 0)) return NextResponse.json({ error: 'market and amount required' }, { status: 400 });
  try {
    return NextResponse.json(await quoteTrade(p.get('market')!, side, kind, amount));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'quote failed' }, { status: 400 });
  }
}
