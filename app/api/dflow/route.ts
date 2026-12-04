import { NextResponse } from 'next/server';
import { listMarkets } from '@/lib/kalshi';

// Kalshi market list for the terminal (Kalshi public API). Path kept for existing callers.
export async function GET() {
  try {
    const markets = await listMarkets();
    return NextResponse.json({ markets, trending: markets.slice(0, 10) }, { headers: { 'Cache-Control': 'public, max-age=60' } });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Kalshi unavailable' }, { status: 502 });
  }
}
