import { NextResponse } from 'next/server';
import { GET as marketsGET } from '../markets/route';
import { GET as kalshiGET } from '../dflow/route';
import { GET as edgeGET } from '../edge/route';
import { GET as signalsGET } from '../signals/route';
import { GET as historyGET } from '../kalshi/[id]/history/route';
import type { Signal } from '@/lib/signals';

export const revalidate = 120;

type M = { question: string; probability?: number; yesPct?: number | null; volume24h: number; category: string; image?: string };
const json = async (r: Response | Promise<Response>) => (await r).json().catch(() => ({}));

/**
 * The only market data the public landing page gets: a small, read-only teaser.
 * Everything else under /api is members-only (see proxy.ts).
 */
export async function GET(req: Request) {
  const [poly, kal, edge, sig] = await Promise.all([
    json(marketsGET()), json(kalshiGET()), json(edgeGET(new Request(new URL('/api/edge', req.url)))), json(signalsGET()),
  ]);
  const signals: Signal[] = (sig.signals ?? []).slice(0, 8);
  const mv = (sig.signals as Signal[] ?? []).find(s => s.kind === 'move' && s.venue === 'Kalshi' && !s.thin);
  const ticker = mv?.href.split('/kalshi/')[1] ?? 'KXBTCMINY-27JAN01-45000.00';
  const hist = await json(historyGET(new Request(new URL(`/api/kalshi/${ticker}/history`, req.url)), { params: Promise.resolve({ id: ticker }) }));
  const row = (m: M, venue: 'p' | 'k') => ({ q: m.question, p: venue === 'p' ? m.probability ?? 0 : (m.yesPct ?? 0) / 100, v24: m.volume24h, cat: m.category, venue, img: m.image });
  const rows = [
    ...((poly.markets ?? []) as M[]).map(m => row(m, 'p')),
    ...((kal.markets ?? []) as M[]).filter(m => m.yesPct != null).map(m => row(m, 'k')),
  ].sort((a, b) => b.v24 - a.v24);
  // keep the top rows for each category tab the landing page shows
  const keep = new Set<number>();
  for (const c of ['all', ...new Set(rows.map(r => r.cat))]) rows.map((r, i) => [r, i] as const).filter(([r]) => c === 'all' || r.cat === c).slice(0, 8).forEach(([, i]) => keep.add(i));
  return NextResponse.json({
    rows: rows.filter((_, i) => keep.has(i)),
    edge: edge.markets ? { assets: edge.assets, markets: edge.markets.slice(0, 12) } : null,
    signals,
    moved: { ticker, title: mv?.title ?? 'BTC dips to $45,000 before 2027', h: (hist.history ?? []).slice(-30) },
  }, { headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300' } });
}
