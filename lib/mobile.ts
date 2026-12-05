/* Data for the Crada Android app (Seeker). Public, read-only, CoinGecko-only.
 * The CoinGecko key stays on the server; the app only ever talks to crada.fun. */
import { cg } from '@/lib/coingecko';

export const ATTRIBUTION = { text: 'Price data by CoinGecko', url: 'https://www.coingecko.com/en/api' } as const;

export interface MobileCoin {
  id: string; symbol: string; name: string; image: string | null; rank: number | null;
  price: number | null; ch1h: number | null; ch24h: number | null; ch7d: number | null;
  mcap: number | null; vol: number | null; spark: number[];
}

export interface MobilePool {
  id: string; name: string; dex: string | null; url: string;
  token: { name: string; symbol: string; image: string | null; address: string | null };
  price: number | null; ch1h: number | null; ch24h: number | null; vol24h: number | null;
  liquidity: number | null; fdv: number | null; createdAt: string | null;
}

interface CgMarket {
  id: string; symbol: string; name: string; image?: string; market_cap_rank?: number | null; current_price?: number | null;
  price_change_percentage_1h_in_currency?: number | null; price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null; market_cap?: number | null; total_volume?: number | null;
  sparkline_in_7d?: { price: number[] };
}

const num = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** Keep about `n` evenly spaced points. */
export function thin<T>(xs: T[], n: number): T[] {
  if (xs.length <= n) return xs;
  const step = (xs.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => xs[Math.round(i * step)]);
}

const toCoin = (m: CgMarket): MobileCoin => ({
  id: m.id, symbol: m.symbol.toUpperCase(), name: m.name, image: m.image ?? null, rank: m.market_cap_rank ?? null,
  price: num(m.current_price), ch1h: num(m.price_change_percentage_1h_in_currency),
  ch24h: num(m.price_change_percentage_24h_in_currency), ch7d: num(m.price_change_percentage_7d_in_currency),
  mcap: num(m.market_cap), vol: num(m.total_volume), spark: thin(m.sparkline_in_7d?.price ?? [], 42),
});

const MARKETS = '/coins/markets?vs_currency=usd&sparkline=true&price_change_percentage=1h,24h,7d';

export async function marketsBy(q: { category?: string; ids?: string[]; perPage?: number }): Promise<MobileCoin[]> {
  const params = [
    q.category ? `&category=${encodeURIComponent(q.category)}` : '',
    q.ids ? `&ids=${q.ids.map(encodeURIComponent).join(',')}` : '',
    `&per_page=${q.perPage ?? 50}&page=1&order=market_cap_desc`,
  ].join('');
  const rows = await cg<CgMarket[]>(`${MARKETS}${params}`, 60);
  return rows.map(toCoin);
}

export async function trendingCoins(): Promise<MobileCoin[]> {
  const t = await cg<{ coins: { item: { id: string } }[] }>('/search/trending', 300);
  const ids = t.coins.map(c => c.item.id);
  const rows = await marketsBy({ ids, perPage: ids.length });
  return ids.map(id => rows.find(r => r.id === id)).filter((x): x is MobileCoin => !!x);
}

/** 24h biggest gainers and losers among the top 1000, with junk (tiny volume, broken % moves) filtered out. */
export async function movers(): Promise<{ gainers: MobileCoin[]; losers: MobileCoin[] }> {
  type G = { id: string; usd_24h_vol?: number; usd_24h_change?: number };
  const d = await cg<{ top_gainers: G[]; top_losers: G[] }>('/coins/top_gainers_losers?vs_currency=usd&duration=24h&top_coins=1000', 300);
  const ok = (g: G) => (g.usd_24h_vol ?? 0) >= 250_000 && Math.abs(g.usd_24h_change ?? 0) < 1000;
  const g = d.top_gainers.filter(ok).slice(0, 15).map(x => x.id);
  const l = d.top_losers.filter(ok).slice(0, 15).map(x => x.id);
  const rows = await marketsBy({ ids: [...g, ...l], perPage: g.length + l.length });
  const pick = (ids: string[]) => ids.map(id => rows.find(r => r.id === id)).filter((x): x is MobileCoin => !!x);
  return { gainers: pick(g), losers: pick(l) };
}

/** Trending Solana pools from CoinGecko's onchain (GeckoTerminal) data: the long tail. */
export async function solanaPools(): Promise<MobilePool[]> {
  type Inc = { id: string; type: string; attributes: { name?: string; symbol?: string; image_url?: string | null; address?: string } };
  type P = {
    id: string; attributes: Record<string, unknown> & { price_change_percentage?: Record<string, string>; volume_usd?: Record<string, string> };
    relationships?: { base_token?: { data?: { id: string } }; dex?: { data?: { id: string } } };
  };
  const d = await cg<{ data: P[]; included?: Inc[] }>('/onchain/networks/solana/trending_pools?include=base_token&page=1', 120);
  const inc = new Map((d.included ?? []).map(i => [i.id, i]));
  return d.data.slice(0, 30).map(p => {
    const a = p.attributes;
    const tok = inc.get(p.relationships?.base_token?.data?.id ?? '')?.attributes;
    const address = String(a.address ?? '');
    const img = tok?.image_url && tok.image_url !== 'missing.png' ? tok.image_url : null;
    return {
      id: p.id, name: String(a.name ?? ''), dex: p.relationships?.dex?.data?.id ?? null,
      url: `https://www.geckoterminal.com/solana/pools/${address}`,
      token: { name: tok?.name ?? String(a.name ?? '').split(' / ')[0], symbol: tok?.symbol ?? '', image: img, address: tok?.address ?? null },
      price: num(a.base_token_price_usd), ch1h: num(a.price_change_percentage?.h1), ch24h: num(a.price_change_percentage?.h24),
      vol24h: num(a.volume_usd?.h24), liquidity: num(a.reserve_in_usd), fdv: num(a.fdv_usd),
      createdAt: typeof a.pool_created_at === 'string' ? a.pool_created_at : null,
    };
  });
}

export async function coinDetail(id: string, days: number) {
  type D = {
    id: string; symbol: string; name: string; image?: { large?: string }; market_cap_rank?: number | null;
    description?: { en?: string }; links?: { homepage?: string[] }; platforms?: Record<string, string>;
    market_data?: {
      current_price?: { usd?: number }; market_cap?: { usd?: number }; total_volume?: { usd?: number };
      high_24h?: { usd?: number }; low_24h?: { usd?: number }; ath?: { usd?: number }; ath_date?: { usd?: string };
      price_change_percentage_24h?: number; price_change_percentage_7d?: number; price_change_percentage_30d?: number;
      circulating_supply?: number; fully_diluted_valuation?: { usd?: number };
    };
  };
  const [d, chart] = await Promise.all([
    cg<D>(`/coins/${id}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false`, 300),
    cg<{ prices: [number, number][] }>(`/coins/${id}/market_chart?vs_currency=usd&days=${days}`, days <= 1 ? 60 : 600),
  ]);
  const md = d.market_data ?? {};
  const desc = (d.description?.en ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return {
    coin: {
      id: d.id, symbol: d.symbol.toUpperCase(), name: d.name, image: d.image?.large ?? null, rank: d.market_cap_rank ?? null,
      price: num(md.current_price?.usd), mcap: num(md.market_cap?.usd), fdv: num(md.fully_diluted_valuation?.usd), vol: num(md.total_volume?.usd),
      high24h: num(md.high_24h?.usd), low24h: num(md.low_24h?.usd), ath: num(md.ath?.usd), athDate: md.ath_date?.usd ?? null,
      ch24h: num(md.price_change_percentage_24h), ch7d: num(md.price_change_percentage_7d), ch30d: num(md.price_change_percentage_30d),
      supply: num(md.circulating_supply), homepage: d.links?.homepage?.find(Boolean) ?? null,
      solanaAddress: d.platforms?.solana || null,
      about: desc.length > 600 ? `${desc.slice(0, 600).replace(/\s\S*$/, '')}…` : desc,
    },
    chart: thin(chart.prices, 120).map(([t, p]) => ({ t: Math.floor(t / 1000), p })),
  };
}
