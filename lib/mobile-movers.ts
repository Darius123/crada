/* The day's biggest moves, each with its most likely cause: the underlying coin (CoinGecko), a large trade, or a fresh story. */
import { GET as marketsGET } from '@/app/api/markets/route';
import { GET as dflowGET } from '@/app/api/dflow/route';
import { GET as edgeGET } from '@/app/api/edge/route';
import { GET as signalsGET } from '@/app/api/signals/route';
import { GET as polyNews } from '@/app/api/market/[id]/news/route';
import { GET as kalNews } from '@/app/api/kalshi/[id]/news/route';

type Asset = 'BTC' | 'ETH' | 'SOL';
interface Sig { id: string; kind: string; title: string; detail: string; size: number; venue: string; href: string; thin: boolean }
export interface Cause { kind: 'coin' | 'whale' | 'news' | 'game' | 'flow'; label: string; asset?: Asset; change?: number; headline?: string; source?: string }
export interface Mover { venue: 'polymarket' | 'kalshi'; id: string; q: string; sub?: string; cat: string; img?: string; from: number; now: number; d: number; v24: number; end?: number; thin: boolean; cause: Cause }

const json = async <T>(r: Response | Promise<Response>): Promise<T | null> => {
  try {
    const x = await r;
    return x.ok ? ((await x.json()) as T) : null;
  } catch {
    return null;
  }
};
const req = (u = 'http://local') => new Request(u);
const COIN: [RegExp, Asset][] = [[/\b(bitcoin|btc)\b/i, 'BTC'], [/\b(ethereum|eth)\b/i, 'ETH'], [/\b(solana|sol)\b/i, 'SOL']];

export async function movers(): Promise<{ moves: Mover[]; coins: Record<Asset, number> }> {
  const [sig, poly, kal, edge] = await Promise.all([
    json<{ signals: Sig[] }>(signalsGET()),
    json<{ markets: { id: string; question: string; category: string; image?: string; volume24h: number; endDate: string; outcomes?: { name: string; probability: number }[] }[] }>(marketsGET()),
    json<{ markets: { id: string; question: string; event?: string; category: string; image?: string; volume24h: number; closeTime: number }[] }>(dflowGET(req())),
    json<{ assets: Record<Asset, { change24h: number }> }>(edgeGET(req())),
  ]);
  const coins = { BTC: edge?.assets.BTC.change24h ?? 0, ETH: edge?.assets.ETH.change24h ?? 0, SOL: edge?.assets.SOL.change24h ?? 0 };
  const signals = sig?.signals ?? [];
  const whales = new Map(signals.filter((s) => s.kind === 'whale').map((s) => [s.href, s]));
  const pm = new Map((poly?.markets ?? []).map((m) => [m.id, m]));
  const km = new Map((kal?.markets ?? []).map((m) => [m.id, m]));

  const out: Mover[] = [];
  for (const s of signals) {
    if (s.kind !== 'move') continue;
    const h = s.href.match(/^\/(market|kalshi)\/([^/?#]+)/);
    const m = s.detail.match(/(Up|Down) (\d+) points? in 24h(?:, (\d+)¢ → (\d+)¢| to (\d+)¢)/);
    if (!h || !m) continue;
    const venue = h[1] === 'market' ? 'polymarket' : 'kalshi';
    const id = decodeURIComponent(h[2]);
    const d = (m[1] === 'Up' ? 1 : -1) * +m[2];
    const now = +(m[4] ?? m[5]) / 100;
    const from = m[3] != null ? +m[3] / 100 : Math.max(0, Math.min(1, now - d / 100));
    const meta = venue === 'polymarket' ? pm.get(id) : km.get(id);
    const lead = venue === 'polymarket' && pm.get(id)?.outcomes && pm.get(id)!.outcomes!.length > 2 ? [...pm.get(id)!.outcomes!].sort((a, b) => b.probability - a.probability)[0].name : undefined;
    const q = meta?.question ?? s.title;
    const cat = meta?.category ?? 'general';
    const isGame = cat === 'sports' || /\bvs\.?\b|\(BO\d\)|Spread:|\bwin on \d{4}-/i.test(q);
    let cause: Cause = isGame ? { kind: 'game', label: 'game' } : { kind: 'flow', label: 'no catalyst' };
    const coin = COIN.find(([rx]) => rx.test(q))?.[1];
    const w = whales.get(s.href);
    if (coin) cause = { kind: 'coin', asset: coin, change: coins[coin], label: `${coin} ${coins[coin] >= 0 ? '+' : '−'}${Math.abs(coins[coin]).toFixed(1)}%` };
    else if (w) cause = { kind: 'whale', label: `$${Math.round(w.size / 1000)}K trade` };
    out.push({
      venue, id, q, sub: lead ?? (venue === 'kalshi' ? (km.get(id)?.event ?? undefined) : undefined), cat, img: meta?.image,
      from, now, d, v24: meta?.volume24h ?? s.size, end: venue === 'polymarket' ? (pm.get(id) ? Date.parse(pm.get(id)!.endDate) / 1000 : undefined) : km.get(id)?.closeTime, thin: s.thin, cause,
    });
  }
  out.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));

  // fresh stories for the biggest moves without a coin or whale behind them
  const ask = out.filter((x) => x.cause.kind === 'flow' || x.cause.kind === 'game').slice(0, 10);
  await Promise.all(ask.map(async (x) => {
    const n = await json<{ news: { title: string; source: string; minsAgo: number }[] }>((x.venue === 'kalshi' ? kalNews : polyNews)(req(), { params: Promise.resolve({ id: x.id }) }));
    const story = n?.news?.find((s) => s.minsAgo <= 36 * 60);
    if (story && x.cause.kind !== 'game') x.cause = { kind: 'news', label: 'news', headline: story.title.replace(/ - [^-]+$/, ''), source: story.source };
  }));
  return { moves: out, coins };
}
