import { NextResponse } from 'next/server';
import { ASSET_IDS, EDGE_SERIES, priceMarket, type Asset, type EdgeMarket, type RawMarket } from '@/lib/edge';
import { getRealizedVol, getSpot } from '@/lib/coingecko';
import { getPerpStats, type PerpStats } from '@/lib/phoenix';

// Kalshi's public market-data API (no key). Tickers match DFlow's tokenized markets 1:1.
const KALSHI = 'https://api.elections.kalshi.com/trade-api/v2';

interface KalshiMarket {
  ticker: string;
  event_ticker: string;
  title: string;
  yes_sub_title?: string;
  close_time: string;
  status: string;
  yes_bid_dollars?: string;
  yes_ask_dollars?: string;
  no_bid_dollars?: string;
  no_ask_dollars?: string;
  volume_24h_fp?: string;
  floor_strike?: number | null;
  cap_strike?: number | null;
  strike_type?: string | null;
}

async function fetchSeries(series: string): Promise<{ series: string; markets: RawMarket[] }> {
  try {
    const res = await fetch(`${KALSHI}/markets?series_ticker=${series}&status=open&limit=100`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 30 },
    });
    if (!res.ok) return { series, markets: [] };
    const data = (await res.json()) as { markets?: KalshiMarket[] };
    const markets: RawMarket[] = (data.markets ?? []).map(m => ({
      ticker: m.ticker,
      eventTicker: m.event_ticker,
      title: m.title,
      yesSubTitle: m.yes_sub_title,
      closeTime: Math.floor(new Date(m.close_time).getTime() / 1000),
      status: 'active',
      yesBid: m.yes_bid_dollars,
      yesAsk: m.yes_ask_dollars,
      noBid: m.no_bid_dollars,
      noAsk: m.no_ask_dollars,
      volume24hFp: m.volume_24h_fp,
      floorStrike: m.floor_strike,
      capStrike: m.cap_strike,
      strikeType: m.strike_type,
    }));
    return { series, markets };
  } catch {
    return { series, markets: [] };
  }
}

export async function GET(req: Request) {
  const ticker = new URL(req.url).searchParams.get('ticker');

  try {
    const assets = Object.keys(ASSET_IDS) as Asset[];
    const [spot, perps, vols, seriesData] = await Promise.all([
      getSpot(assets.map(a => ASSET_IDS[a])),
      Promise.all(assets.map(a => getPerpStats(a))),
      Promise.all(assets.map(a => getRealizedVol(ASSET_IDS[a]).catch(() => null))),
      Promise.all(Object.keys(EDGE_SERIES).map(fetchSeries)),
    ]);

    const assetInfo = Object.fromEntries(
      assets.map((a, i) => [a, { spot: spot[ASSET_IDS[a]]?.usd ?? null, change24h: spot[ASSET_IDS[a]]?.change24h ?? 0, vol: vols[i], perp: perps[i] }]),
    ) as Record<Asset, { spot: number | null; change24h: number; vol: number | null; perp: PerpStats | null }>;

    const now = Date.now() / 1000;
    const markets: EdgeMarket[] = [];
    for (const { series, markets: raw } of seriesData) {
      const { asset } = EDGE_SERIES[series];
      const { spot: S, vol } = assetInfo[asset];
      if (!S || !vol) continue;
      for (const m of raw) {
        const priced = priceMarket(m, series, S, vol, now);
        if (priced) markets.push(priced);
      }
    }
    markets.sort((a, b) => b.edge - a.edge);

    if (ticker) {
      const one = markets.find(m => m.ticker === ticker);
      return one
        ? NextResponse.json({ market: one, asset: assetInfo[one.asset], source: 'CoinGecko API' })
        : NextResponse.json({ market: null }, { status: 404 });
    }

    return NextResponse.json({
      updatedAt: new Date().toISOString(),
      model: 'Zero-drift lognormal on CoinGecko spot + 90-day realised volatility',
      source: 'CoinGecko API',
      assets: assetInfo,
      markets,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Edge engine failed';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
