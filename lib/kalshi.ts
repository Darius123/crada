/* Kalshi public market-data API (no key, no proxy). Used for the market list and market details.
 * Kalshi's open-market list is unsorted and very long, so the terminal lists the busiest series:
 * chosen by lifetime volume per category (Dec 2026) and kept only if they had open markets.
 * Regenerate occasionally; Crada Edge's crypto series and the 2028 nominations are always included. */
import { EDGE_SERIES } from '@/lib/edge';

export const KALSHI = 'https://api.elections.kalshi.com/trade-api/v2';

type Cat = 'politics' | 'crypto' | 'sports' | 'general';
const LISTED: [string, Cat][] = [
  ['KXGOVTSHUTDOWN', 'politics'],
  ['KXTRUMPPARDON', 'politics'],
  ['KXNEXTPRESSECPERM', 'politics'],
  ['KXTRUMPOUT27', 'politics'],
  ['KXUSAIRANAGREEMENT', 'politics'],
  ['KXTRUMPAPPROVE', 'politics'],
  ['KXCABOUT', 'politics'],
  ['KXCRYPTOSTRUCTURE', 'politics'],
  ['KXEOWEEK', 'politics'],
  ['KXGOVTSHUTLENGTH', 'politics'],
  ['KXMIDTERMMOV', 'politics'],
  ['POPVOTEMOV', 'politics'],
  ['KXBALANCEPOWERCOMBO', 'politics'],
  ['KXFEDDECISION', 'general'],
  ['KXCPIYOY', 'general'],
  ['KXDIESELD', 'general'],
  ['KXCPICORE', 'general'],
  ['KXGDP', 'general'],
  ['KXINXY', 'general'],
  ['KXINX', 'general'],
  ['KXUSDJPY', 'general'],
  ['KXBTC50VS100', 'crypto'],
  ['KXSATOSHIBTCYEAR', 'crypto'],
  ['KXETHY', 'crypto'],
  ['KXXRPMAXMON', 'crypto'],
  ['KXSOLMAXMON', 'crypto'],
  ['KXNBAGAME', 'sports'],
  ['KXNFLGAME', 'sports'],
  ['KXWTACHALLENGERMATCH', 'sports'],
  ['KXNCAAFSPREAD', 'sports'],
  ['KXLALIGAGAME', 'sports'],
  ['KXCS2GAME', 'sports'],
  ['KXATPCHALLENGERMATCH', 'sports'],
  ['KXNBASPREAD', 'sports'],
  ['KXEPLGAME', 'sports'],
  ['KXNHLGAME', 'sports'],
  ['KXMARMAD', 'sports'],
  ['KXUCLGAME', 'sports'],
  ['KXNCAAWBGAME', 'sports'],
  ['KXTIME', 'general'],
  ['KXOSCARNOMPIC', 'general'],
  ['KXLLM1', 'general'],
  ['KXALIENS', 'general'],
  ['KXTOPAI', 'general'],
  ['KXHIGHLAX', 'general'],
  ['KXHIGHMIA', 'general'],
  ['KXHIGHCHI', 'general'],
  ['KXNATGASD', 'general'],
  ['KXPRESNOMR', 'politics'],
  ['KXPRESNOMD', 'politics'],
  ...Object.keys(EDGE_SERIES).map(s => [s, 'crypto'] as [string, Cat]),
];
const SERIES = [...new Map(LISTED).entries()];

export interface KalshiRaw {
  ticker: string; event_ticker: string; title: string; yes_sub_title?: string; no_sub_title?: string; status: string; result?: string;
  yes_bid_dollars?: string; yes_ask_dollars?: string; no_bid_dollars?: string; no_ask_dollars?: string; last_price_dollars?: string;
  volume_fp?: string; volume_24h_fp?: string; open_interest_fp?: string; close_time: string; open_time: string;
  rules_primary?: string; can_close_early?: boolean; early_close_condition?: string;
}

const num = (v?: string | null) => (v == null || v === '' ? null : parseFloat(v));
export const seriesOf = (eventTicker: string) => eventTicker.split('-')[0];
export const seriesImage = (eventTicker: string) => `https://kalshi-public-docs.s3.amazonaws.com/series-images-webp/${seriesOf(eventTicker)}.webp`;
// Kalshi's own event page until DFlow API access lands (then trades route through DFlow on Solana)
export const tradeUrl = (eventTicker: string) => `https://kalshi.com/events/${eventTicker}`;

/** One market, normalised to the shape the app's Kalshi pages use. */
export function toMarket(m: KalshiRaw) {
  // Kalshi titles often leave the outcome to yes_sub_title ("Who will win?" → "J.D. Vance")
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  const sub = m.yes_sub_title && !norm(m.title).includes(norm(m.yes_sub_title)) ? m.yes_sub_title : '';
  return {
    id: m.ticker,
    question: m.title,
    subtitle: sub,
    status: m.status === 'active' ? 'active' : m.status,
    result: m.result || null,
    yesBid: num(m.yes_bid_dollars), yesAsk: num(m.yes_ask_dollars),
    noBid: num(m.no_bid_dollars), noAsk: num(m.no_ask_dollars),
    volume: num(m.volume_fp) ?? 0,
    volume24h: num(m.volume_24h_fp) ?? 0,
    openInterest: num(m.open_interest_fp) ?? 0,
    closeTime: Math.floor(Date.parse(m.close_time) / 1000),
    openTime: Math.floor(Date.parse(m.open_time) / 1000),
    rulesPrimary: m.rules_primary ?? '',
    canCloseEarly: !!m.can_close_early,
    earlyCloseCondition: m.early_close_condition ?? '',
    eventTicker: m.event_ticker,
    image: seriesImage(m.event_ticker),
    tradeUrl: tradeUrl(m.event_ticker),
  };
}
export type KalshiMarket = ReturnType<typeof toMarket>;

export async function getMarket(ticker: string): Promise<KalshiMarket | null> {
  try {
    const res = await fetch(`${KALSHI}/markets/${encodeURIComponent(ticker)}`, { headers: { Accept: 'application/json' }, next: { revalidate: 30 } });
    if (!res.ok) return null;
    return toMarket(((await res.json()) as { market: KalshiRaw }).market);
  } catch {
    return null;
  }
}

/** Open, contested markets (5–95¢) across the listed series, busiest first; at most 12 per series. */
export async function listMarkets(limit = 300) {
  // at most 8 requests in flight: Kalshi rate-limits bursts
  const pool = async <T, R>(items: T[], n: number, fn: (x: T) => Promise<R>) => {
    const out: R[] = new Array(items.length); let i = 0;
    await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const j = i++; out[j] = await fn(items[j]); } }));
    return out;
  };
  const pages = await pool(SERIES, 8, async ([s, cat]) => {
    try {
      const res = await fetch(`${KALSHI}/events?series_ticker=${s}&status=open&with_nested_markets=true&limit=100`, { headers: { Accept: 'application/json' }, next: { revalidate: 60 } });
      if (!res.ok) return [];
      const events = ((await res.json()) as { events?: { title: string; sub_title?: string; markets?: KalshiRaw[] }[] }).events ?? [];
      return events.flatMap(e => (e.markets ?? []).map(m => ({ m, cat, event: e.sub_title ? `${e.title} · ${e.sub_title}` : e.title })))
        .filter(({ m }) => { const a = num(m.yes_ask_dollars); return m.status === 'active' && a != null && a >= 0.05 && a <= 0.95; })
        .sort((a, b) => (num(b.m.volume_24h_fp) ?? 0) - (num(a.m.volume_24h_fp) ?? 0))
        .slice(0, 12);
    } catch {
      return [];
    }
  });
  return pages.flat()
    .map(({ m, cat, event }) => {
      const k = toMarket(m);
      const yes = k.yesBid != null && k.yesAsk != null ? (k.yesBid + k.yesAsk) / 2 : k.yesAsk!;
      return {
        id: k.id,
        question: k.question,
        event: event !== k.question ? event : '',
        category: cat,
        status: k.status,
        result: k.result,
        yesPct: Math.round(yes * 100),
        noPct: 100 - Math.round(yes * 100),
        volume: k.volume,
        volume24h: k.volume24h,
        closeTime: k.closeTime,
        image: k.image,
        tradeUrl: k.tradeUrl,
      };
    })
    .sort((a, b) => b.volume24h - a.volume24h)
    .slice(0, limit);
}
