/* Server-side: live inputs for Crada Edge (Kalshi order books, CoinGecko spot + vol, Phoenix perps). */
import { ASSET_IDS, EDGE_SERIES, priceMarket, type Asset, type EdgeMarket, type RawMarket } from '@/lib/edge';
import { getRealizedVol, getSpot } from '@/lib/coingecko';
import { getPerpStats, type PerpStats } from '@/lib/phoenix';

// Kalshi's public market-data API (no key). Tickers match DFlow's tokenized markets 1:1.
export const KALSHI = 'https://api.elections.kalshi.com/trade-api/v2';

export interface KalshiMarket {
  ticker: string;
  event_ticker: string;
  title: string;
  yes_sub_title?: string;
  close_time: string;
  yes_bid_dollars?: string;
  yes_ask_dollars?: string;
  no_bid_dollars?: string;
  no_ask_dollars?: string;
  last_price_dollars?: string;
  previous_price_dollars?: string;
  volume_24h_fp?: string;
  floor_strike?: number | null;
  cap_strike?: number | null;
  strike_type?: string | null;
}

export type AssetInfo = Record<Asset, { spot: number | null; change24h: number; vol: number | null; perp: PerpStats | null }>;

export async function fetchKalshiSeries(series: string): Promise<KalshiMarket[]> {
  try {
    const res = await fetch(`${KALSHI}/markets?series_ticker=${series}&status=open&limit=100`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 30 },
    });
    if (!res.ok) return [];
    return ((await res.json()) as { markets?: KalshiMarket[] }).markets ?? [];
  } catch {
    return [];
  }
}

export const toRaw = (m: KalshiMarket): RawMarket => ({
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
});

export async function getEdgeData(): Promise<{ assets: AssetInfo; markets: EdgeMarket[]; kalshi: Record<string, KalshiMarket[]> }> {
  const assets = Object.keys(ASSET_IDS) as Asset[];
  const seriesList = Object.keys(EDGE_SERIES);
  const [spot, perps, vols, series] = await Promise.all([
    getSpot(assets.map(a => ASSET_IDS[a])),
    Promise.all(assets.map(a => getPerpStats(a))),
    Promise.all(assets.map(a => getRealizedVol(ASSET_IDS[a]).catch(() => null))),
    Promise.all(seriesList.map(fetchKalshiSeries)),
  ]);

  const info = Object.fromEntries(
    assets.map((a, i) => [a, { spot: spot[ASSET_IDS[a]]?.usd ?? null, change24h: spot[ASSET_IDS[a]]?.change24h ?? 0, vol: vols[i], perp: perps[i] }]),
  ) as AssetInfo;

  const now = Date.now() / 1000;
  const markets: EdgeMarket[] = [];
  const kalshi: Record<string, KalshiMarket[]> = {};
  seriesList.forEach((s, i) => {
    kalshi[s] = series[i];
    const { asset } = EDGE_SERIES[s];
    const { spot: S, vol } = info[asset];
    if (!S || !vol) return;
    for (const m of series[i]) {
      const priced = priceMarket(toRaw(m), s, S, vol, now);
      if (priced) markets.push(priced);
    }
  });
  markets.sort((a, b) => b.edge - a.edge);
  return { assets: info, markets, kalshi };
}
