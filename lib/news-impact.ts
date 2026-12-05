/* How each headline moved each outcome: price just before the story, 24h after it, and now. */
import { GET as polyNews } from '@/app/api/market/[id]/news/route';
import { GET as kalNews } from '@/app/api/kalshi/[id]/news/route';
import { GET as kalHistory } from '@/app/api/kalshi/[id]/history/route';

const GAMMA = 'https://gamma-api.polymarket.com';
type Pt = { t: number; p: number };
interface Story { title: string; link: string; source: string; minsAgo: number; sentiment?: string }
export interface Move { outcome: string; before: number; after: number; now: number; mentioned: boolean }
export interface Impact { title: string; link: string; source: string; minsAgo: number; at: number; moves: Move[]; inRange: boolean }

const call = async <T>(fn: (r: Request, c: { params: Promise<{ id: string }> }) => Promise<Response>, id: string): Promise<T | null> => {
  try {
    const r = await fn(new Request('http://local'), { params: Promise.resolve({ id }) });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
};

async function clob(token: string): Promise<Pt[]> {
  try {
    const r = await fetch(`https://clob.polymarket.com/prices-history?market=${token}&interval=1m&fidelity=60`, { next: { revalidate: 300 } });
    return ((await r.json()).history ?? []) as Pt[];
  } catch {
    return [];
  }
}

const yesPrice = (m: { outcomePrices?: string }) => {
  try { return parseFloat(JSON.parse(m.outcomePrices ?? '[]')[0]) || 0 } catch { return 0 }
};

/** Up to five outcomes with their price history. Binary markets give YES (and NO is its mirror). */
async function outcomes(venue: string, id: string): Promise<{ name: string; h: Pt[] }[]> {
  if (venue === 'kalshi') {
    const d = await call<{ history: Pt[] }>(kalHistory, id);
    return d?.history?.length ? [{ name: 'Yes', h: d.history }] : [];
  }
  if (id.startsWith('event_')) {
    const r = await fetch(`${GAMMA}/events/${id.slice(6)}`, { next: { revalidate: 300 } });
    if (!r.ok) return [];
    const ev = (await r.json()) as { markets?: { clobTokenIds?: string; outcomePrices?: string; groupItemTitle?: string; question?: string; closed?: boolean }[] };
    const top = (ev.markets ?? []).filter((m) => !m.closed && m.clobTokenIds).sort((a, b) => yesPrice(b) - yesPrice(a)).slice(0, 5);
    return Promise.all(top.map(async (m) => ({ name: m.groupItemTitle || m.question || 'Outcome', h: await clob(JSON.parse(m.clobTokenIds!)[0]) })));
  }
  const r = await fetch(`${GAMMA}/markets?id=${encodeURIComponent(id)}`, { next: { revalidate: 3600 } });
  const m = ((await r.json()) as { clobTokenIds?: string }[])[0];
  return m?.clobTokenIds ? [{ name: 'Yes', h: await clob(JSON.parse(m.clobTokenIds)[0]) }] : [];
}

const at = (h: Pt[], t: number) => h.reduce<number | null>((a, x) => (x.t <= t ? x.p : a), null)

export async function newsImpact(venue: string, id: string): Promise<{ stories: Impact[]; binary: boolean }> {
  const [news, outs] = await Promise.all([
    call<{ news: Story[] }>(venue === 'kalshi' ? kalNews : polyNews, id),
    outcomes(venue, id),
  ]);
  const now = Date.now() / 1000;
  const binary = outs.length === 1;
  const stories = (news?.news ?? []).map((n) => {
    const t = now - n.minsAgo * 60;
    const said = (n.sentiment ?? '').toLowerCase();
    const moves: Move[] = outs.flatMap(({ name, h }) => {
      if (h.length < 2) return [];
      const before = at(h, t) ?? null;
      if (before == null) return [];
      const after = at(h, Math.min(t + 86400, now)) ?? before;
      const last = h[h.length - 1].p;
      const mentioned = !!said && said !== 'neutral' && (said === name.toLowerCase() || (binary && said === 'yes'));
      return [{ outcome: name, before, after, now: last, mentioned }];
    });
    // most-moved first, the outcome the headline names on top
    moves.sort((a, b) => Number(b.mentioned) - Number(a.mentioned) || Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
    const first = outs[0]?.h[0]?.t ?? now;
    return { title: n.title.replace(/ - [^-]+$/, ''), link: n.link, source: n.source, minsAgo: n.minsAgo, at: Math.round(t), moves: moves.slice(0, 3), inRange: t >= first };
  });
  return { stories, binary };
}
