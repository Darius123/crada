/* Crada signals: only real, measured events. No random picks, scores or times.
 *
 *  move   — a market's price moved ≥4 points in 24h (Polymarket oneDayPriceChange, Kalshi previous→last price)
 *  whale  — one Polymarket trade ≥ $20,000 (data-api v2), outside near-certain prices
 *  gap    — the same crypto question priced ≥3 points apart on Kalshi and Polymarket
 *  edge   — Crada fair value ≥10 points from the tradable ask
 */
import { EDGE_SERIES, fairValue, type Asset } from '@/lib/edge';
import { getEdgeData } from '@/lib/edge-data';

export type SignalKind = 'move' | 'whale' | 'gap' | 'edge';

export interface Signal {
  id: string;
  kind: SignalKind;
  title: string;        // the market, in plain words
  detail: string;       // what happened, with numbers
  size: number;         // the measured magnitude (points, dollars or contracts)
  sizeUnit: 'pts' | 'usd' | 'contracts';
  at: number | null;    // unix seconds of the event, or null for a 24h window / current state
  window: '24h' | 'now' | null;
  venue: 'Polymarket' | 'Kalshi' | 'Both';
  href: string;
  thin?: boolean;       // moved on very little volume
  strength: number;     // for ordering only: each kind normalised to ~1 at a strong reading
}

const GAMMA = 'https://gamma-api.polymarket.com';
const DATA = 'https://data-api.polymarket.com/v2';

interface GammaMarket {
  id: string; question: string; outcomePrices?: string; lastTradePrice?: number;
  oneDayPriceChange?: number; volume24hr?: number; closed?: boolean;
}

const yesPrice = (m: GammaMarket) => {
  try { return parseFloat(JSON.parse(m.outcomePrices ?? '[]')[0]); } catch { return m.lastTradePrice ?? NaN; }
};

async function json<T>(url: string, revalidate: number): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' }, next: { revalidate } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch { return null; }
}

const pts = (x: number) => Math.round(Math.abs(x) * 100);
const cents = (x: number) => `${Math.round(x * 100)}¢`;

export async function getSignals(): Promise<{ signals: Signal[]; updatedAt: string }> {
  const [gamma, trades, edge] = await Promise.all([
    json<GammaMarket[]>(`${GAMMA}/markets?limit=500&active=true&closed=false&order=volume24hr&ascending=false`, 60),
    json<{ data: { proxy_wallet: string; side: string; size: number; price: number; timestamp: number; title: string; outcome: string; slug: string; transaction_hash: string }[] }>(
      `${DATA}/trades?limit=200&filter_type=CASH&filter_amount=20000`, 30),
    getEdgeData().catch(() => null),
  ]);
  const out: Signal[] = [];

  // ── moves: Polymarket
  for (const m of gamma ?? []) {
    const p = yesPrice(m), d = m.oneDayPriceChange ?? 0, v = m.volume24hr ?? 0;
    if (!isFinite(p) || p > 0.97 || p < 0.03 || Math.abs(d) < 0.04) continue; // skip settling markets
    const thin = v < 5000;
    out.push({
      id: `move-pm-${m.id}`, kind: 'move', title: m.question,
      detail: `${d > 0 ? 'Up' : 'Down'} ${pts(d)} points in 24h to ${cents(p)} on Polymarket`,
      size: Math.round(v), sizeUnit: 'usd', at: null, window: '24h', venue: 'Polymarket',
      href: `/market/${m.id}`, thin, strength: (Math.abs(d) / 0.12) * (thin ? 0.15 : 1),
    });
  }

  // ── moves: Kalshi crypto markets (previous → last traded price)
  const names = new Map<string, string>();
  edge?.markets.forEach(m => names.set(m.ticker, m.kind === 'terminal' ? `${m.asset} price on Jan 1: ${m.label}` : `${m.asset} ${m.label.toLowerCase()} before 2027`));
  for (const list of Object.values(edge?.kalshi ?? {})) {
    for (const m of list) {
      const last = parseFloat(m.last_price_dollars ?? ''), prev = parseFloat(m.previous_price_dollars ?? '');
      if (!last || !prev || Math.abs(last - prev) < 0.04) continue;
      const v = parseFloat(m.volume_24h_fp ?? '0'), thin = v < 1000, d = last - prev;
      out.push({
        id: `move-k-${m.ticker}`, kind: 'move', title: names.get(m.ticker) ?? m.title,
        detail: `${d > 0 ? 'Up' : 'Down'} ${pts(d)} points in 24h, ${cents(prev)} → ${cents(last)} on Kalshi`,
        size: Math.round(v), sizeUnit: 'contracts', at: null, window: '24h', venue: 'Kalshi',
        href: `/kalshi/${m.ticker}`, thin, strength: (Math.abs(d) / 0.12) * (thin ? 0.15 : 1),
      });
    }
  }

  // ── large trades
  const big = (trades?.data ?? []).filter(t => t.price <= 0.96 && t.price >= 0.04).sort((a, b) => b.size * b.price - a.size * a.price).slice(0, 20);
  for (const t of big) {
    const usd = Math.round(t.size * t.price);
    out.push({
      id: `whale-${t.transaction_hash}-${t.outcome}`, kind: 'whale', title: t.title,
      detail: `${t.side === 'BUY' ? 'Bought' : 'Sold'} ${t.outcome} at ${cents(t.price)} on Polymarket`,
      size: usd, sizeUnit: 'usd', at: t.timestamp, window: null, venue: 'Polymarket',
      href: `/trader/${t.proxy_wallet}`, strength: usd / 110000,
    });
  }

  // ── venue gaps: Polymarket "Will Bitcoin dip to / reach $X by December 31, 2026?" vs Kalshi year-end touch markets
  if (edge) {
    const re = /^Will (Bitcoin|Ethereum|Solana) (dip to|reach) \$([\d,]+) by December 31, 2026\?$/;
    const ASSET: Record<string, Asset> = { Bitcoin: 'BTC', Ethereum: 'ETH', Solana: 'SOL' };
    for (const m of gamma ?? []) {
      const r = m.question.match(re);
      if (!r) continue;
      const asset = ASSET[r[1]], kind = r[2] === 'dip to' ? 'touch-down' : 'touch-up', k = +r[3].replace(/,/g, '');
      const km = edge.markets.find(x => x.asset === asset && x.kind === kind && x.k === k && EDGE_SERIES[x.series]);
      const pp = yesPrice(m);
      if (!km || !isFinite(pp)) continue;
      const kp = km.mid ?? km.yesAsk;
      if (kp == null || Math.abs(kp - pp) < 0.03) continue;
      const spot = edge.assets[asset].spot, vol = edge.assets[asset].vol;
      const fair = spot && vol ? fairValue(km, spot, vol) : null;
      out.push({
        id: `gap-${km.ticker}`, kind: 'gap', title: m.question,
        detail: `Kalshi ${(kp * 100).toFixed(1)}% vs Polymarket ${(pp * 100).toFixed(1)}%${fair != null ? `. Crada fair ${(fair * 100).toFixed(1)}%` : ''}. Check both rules before trading it.`,
        size: Math.abs(kp - pp) * 100, sizeUnit: 'pts', at: null, window: 'now', venue: 'Both',
        href: `/kalshi/${km.ticker}`, strength: Math.abs(kp - pp) / 0.09,
      });
    }
  }

  // ── edges
  for (const m of edge?.markets ?? []) {
    if (m.edge < 0.10 || !m.side) continue;
    const ask = m.side === 'yes' ? m.yesAsk : m.noAsk;
    out.push({
      id: `edge-${m.ticker}`, kind: 'edge', title: names.get(m.ticker) ?? m.title,
      detail: `Market ${((m.mid ?? m.yesAsk ?? 0) * 100).toFixed(0)}%, Crada fair ${(m.fair * 100).toFixed(0)}%. Buy ${m.side.toUpperCase()} at ${cents(ask ?? 0)}`,
      size: m.edge * 100, sizeUnit: 'pts', at: null, window: 'now', venue: 'Kalshi',
      href: `/kalshi/${m.ticker}`, strength: m.edge / 0.26,
    });
  }

  out.sort((a, b) => b.strength - a.strength);
  return { signals: out, updatedAt: new Date().toISOString() };
}
