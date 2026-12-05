import { NextRequest, NextResponse } from 'next/server';
import { listCradaMarkets } from '@/lib/pmamm/server';
import { walletState } from '@/lib/pmamm/mobile';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Crada's devnet pm-AMM markets, plus (with ?wallet=) that wallet's test USDC and positions. */
export async function GET(req: NextRequest) {
  const wallet = req.nextUrl.searchParams.get('wallet');
  try {
    const list = await listCradaMarkets();
    const me = wallet ? await walletState(wallet, list.markets.map((m) => m.address)).catch(() => null) : null;
    return NextResponse.json({ ...list, wallet: me });
  } catch (e) {
    return NextResponse.json({ markets: [], error: e instanceof Error ? e.message : 'unavailable' }, { status: 502 });
  }
}
