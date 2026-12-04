/**
 * Crada's pm-AMM markets carry their terms in the on-chain market name (max 64 bytes),
 * so any client can read what a market is about without a database:
 *
 *   "BTC above $97,500 · Dec 6 18:00 UTC"
 *   "BTC below $90,000 · Dec 31 22:00 UTC"
 *   "ETH $3,000–$3,250 · Dec 31 22:00 UTC"
 *   "BTC hits $100,000 by Dec 31 22:00 UTC"
 *   "SOL dips to $120 by Dec 31 22:00 UTC"
 *
 * The expiry itself is the market's on-chain endTs; the time in the name is for people.
 */
import type { Asset, EdgeKind } from '@/lib/edge';

export interface PmSpec {
  asset: Asset;
  kind: EdgeKind;          // 'terminal' (price at expiry) | 'touch-up' | 'touch-down' (any time before expiry)
  lo: number | null;       // terminal lower bound (YES if price >= lo)
  hi: number | null;       // terminal upper bound (YES if price < hi)
  k: number | null;        // touch barrier
}

export const COINGECKO_ID: Record<Asset, string> = { BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana' };

const money = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: n < 100 ? 2 : 0 })}`;
const num = (s: string) => Number(s.replace(/[$,]/g, ''));

export function stamp(ts: number): string {
  const d = new Date(ts * 1000);
  const mon = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return `${mon} ${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
}

export function specName(s: PmSpec, endTs: number): string {
  const when = stamp(endTs);
  if (s.kind === 'touch-up') return `${s.asset} hits ${money(s.k!)} by ${when}`;
  if (s.kind === 'touch-down') return `${s.asset} dips to ${money(s.k!)} by ${when}`;
  if (s.lo != null && s.hi != null) return `${s.asset} ${money(s.lo)}–${money(s.hi)} · ${when}`;
  if (s.lo != null) return `${s.asset} above ${money(s.lo)} · ${when}`;
  return `${s.asset} below ${money(s.hi!)} · ${when}`;
}

export function parseSpec(name: string): PmSpec | null {
  let m = name.match(/^(BTC|ETH|SOL) (above|below|hits|dips to) (\$[\d,.]+)/);
  if (m) {
    const asset = m[1] as Asset, v = num(m[3]);
    if (m[2] === 'above') return { asset, kind: 'terminal', lo: v, hi: null, k: null };
    if (m[2] === 'below') return { asset, kind: 'terminal', lo: null, hi: v, k: null };
    if (m[2] === 'hits') return { asset, kind: 'touch-up', lo: null, hi: null, k: v };
    return { asset, kind: 'touch-down', lo: null, hi: null, k: v };
  }
  m = name.match(/^(BTC|ETH|SOL) (\$[\d,.]+)–(\$[\d,.]+)/);
  if (m) return { asset: m[1] as Asset, kind: 'terminal', lo: num(m[2]), hi: num(m[3]), k: null };
  return null;
}

/** Plain-English rule shown next to every market. */
export function ruleText(s: PmSpec, endTs: number): string {
  const when = stamp(endTs);
  const src = 'the CoinGecko USD price';
  if (s.kind === 'touch-up') return `YES if ${src} of ${s.asset} reaches ${money(s.k!)} at any point before ${when}.`;
  if (s.kind === 'touch-down') return `YES if ${src} of ${s.asset} falls to ${money(s.k!)} at any point before ${when}.`;
  if (s.lo != null && s.hi != null) return `YES if ${src} of ${s.asset} at ${when} is at least ${money(s.lo)} and below ${money(s.hi)}.`;
  if (s.lo != null) return `YES if ${src} of ${s.asset} at ${when} is at least ${money(s.lo)}.`;
  return `YES if ${src} of ${s.asset} at ${when} is below ${money(s.hi!)}.`;
}

/** Settle a terminal market from the price at expiry, or a touch market from the high/low over its life. */
export function settles(s: PmSpec, atExpiry: number, high: number, low: number): boolean {
  if (s.kind === 'touch-up') return high >= s.k!;
  if (s.kind === 'touch-down') return low <= s.k!;
  return (s.lo == null || atExpiry >= s.lo) && (s.hi == null || atExpiry < s.hi);
}
