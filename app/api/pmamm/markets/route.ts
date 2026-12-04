import { NextResponse } from 'next/server';
import { listCradaMarkets } from '@/lib/pmamm/server';

export const runtime = 'nodejs';
export const revalidate = 20;

/** Crada's pm-AMM markets with live pool price, Crada fair value and the Kalshi market each one mirrors. */
export async function GET() {
  try {
    return NextResponse.json(await listCradaMarkets(), { headers: { 'Cache-Control': 's-maxage=20, stale-while-revalidate=60' } });
  } catch (e) {
    return NextResponse.json({ markets: [], error: e instanceof Error ? e.message : 'unavailable' }, { status: 502 });
  }
}
