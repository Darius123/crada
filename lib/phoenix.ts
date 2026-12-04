/* Phoenix perps — public market data (no key). Docs: https://docs.phoenix.trade/api */

const PHOENIX_API = 'https://perp-api.phoenix.trade';

export interface PerpStats {
  symbol: string;
  mark: number;
  oracle: number;
  change24h: number;          // fraction
  fundingAnnualized: number;  // fraction per year (0.106 = 10.6%/yr); >0 = longs pay shorts
  openInterest: number;       // base units
  dayVolumeUsd: number;
  url: string;
}

export const phoenixMarketUrl = (symbol: string) => `https://phoenix.trade/${symbol}`;

export async function getPerpStats(symbol: string): Promise<PerpStats | null> {
  try {
    const res = await fetch(`${PHOENIX_API}/v1/market/${symbol}/stats/latest`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 30 },
    });
    if (!res.ok) return null;
    const s = await res.json();
    if (!s?.mark_price) return null;
    return {
      symbol,
      mark: s.mark_price,
      oracle: s.oracle_price ?? s.mark_price,
      change24h: s.prev_day_mark_price ? s.mark_price / s.prev_day_mark_price - 1 : 0,
      fundingAnnualized: (s.annualized_funding_rate ?? 0) / 100,
      openInterest: s.open_interest ?? 0,
      dayVolumeUsd: s.day_volume_usd ?? 0,
      url: phoenixMarketUrl(symbol),
    };
  } catch {
    return null;
  }
}
