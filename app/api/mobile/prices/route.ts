import { NextResponse } from 'next/server';
import { ATTRIBUTION, marketsBy, movers, solanaPools, trendingCoins } from '@/lib/mobile';

export const revalidate = 60;

const LISTS = ['top', 'solana', 'trending', 'movers', 'onchain'] as const;
type List = (typeof LISTS)[number];

/** Public: CoinGecko prices for the Crada Android app. ?list=top|solana|trending|movers|onchain */
export async function GET(req: Request) {
  const list = (new URL(req.url).searchParams.get('list') ?? 'top') as List;
  if (!LISTS.includes(list)) return NextResponse.json({ error: 'unknown list' }, { status: 400 });
  try {
    const body =
      list === 'top' ? { coins: await marketsBy({ perPage: 50 }) }
      : list === 'solana' ? { coins: await marketsBy({ category: 'solana-ecosystem', perPage: 50 }) }
      : list === 'trending' ? { coins: await trendingCoins() }
      : list === 'movers' ? await movers()
      : { pools: await solanaPools() };
    return NextResponse.json({ list, ...body, attribution: ATTRIBUTION, updatedAt: Date.now() }, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch (e) {
    return NextResponse.json({ error: 'prices unavailable', detail: String(e) }, { status: 502 });
  }
}
