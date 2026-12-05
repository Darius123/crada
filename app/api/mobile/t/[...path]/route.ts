import { NextResponse } from 'next/server';
import { GET as markets } from '@/app/api/markets/route';
import { GET as dflow } from '@/app/api/dflow/route';
import { GET as edge } from '@/app/api/edge/route';
import { GET as signals } from '@/app/api/signals/route';
import { GET as spotHistory } from '@/app/api/spot-history/route';
import { GET as leaderboard } from '@/app/api/leaderboard/route';
import { GET as poly } from '@/app/api/market/[id]/route';
import { GET as polyHistory } from '@/app/api/market/[id]/history/route';
import { GET as polyBook } from '@/app/api/market/[id]/book/route';
import { GET as polyNews } from '@/app/api/market/[id]/news/route';
import { GET as kalshi } from '@/app/api/kalshi/[id]/route';
import { GET as kalshiHistory } from '@/app/api/kalshi/[id]/history/route';
import { GET as kalshiBook } from '@/app/api/kalshi/[id]/book/route';
import { GET as kalshiNews } from '@/app/api/kalshi/[id]/news/route';
import type { NextRequest } from 'next/server';

type ById = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
const LIST: Record<string, (req: NextRequest) => Promise<Response>> = {
  markets: () => markets(), kalshi: () => dflow(), edge: req => edge(req), signals: () => signals(),
  'spot-history': req => spotHistory(req), leaderboard: req => leaderboard(req),
};
const BY_ID: Record<string, Record<string, ById>> = {
  market: { '': poly, history: polyHistory, book: polyBook, news: polyNews },
  kalshi: { '': kalshi, history: kalshiHistory, book: kalshiBook, news: kalshiNews },
};

/**
 * Read-only terminal data for the Crada Android app: the same handlers the web terminal uses.
 * /api/mobile/t/markets | kalshi | edge | signals | spot-history?asset= | leaderboard?...
 * /api/mobile/t/market/<id>[/history|/book|/news], /api/mobile/t/kalshi/<ticker>[/history|/book|/news]
 * (No AI "explain" here: it costs money per call.)
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path;
  if (path.length === 1 && LIST[path[0]]) return LIST[path[0]](req);
  if ((path.length === 2 || path.length === 3) && BY_ID[path[0]] && /^[\w.-]{1,120}$/.test(path[1])) {
    const h = BY_ID[path[0]][path[2] ?? ''];
    if (h) return h(req, { params: Promise.resolve({ id: path[1] }) });
  }
  return NextResponse.json({ error: 'not found' }, { status: 404 });
}
