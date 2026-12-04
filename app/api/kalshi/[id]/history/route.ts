import { NextResponse } from 'next/server';

// Real price history from Kalshi's public market-data API (no key).
// Candlesticks need the series ticker, which we read from the market's event.
const KALSHI = 'https://api.elections.kalshi.com/trade-api/v2';

interface Candle {
  end_period_ts: number;
  price?: { close_dollars?: string | null; mean_dollars?: string | null };
  yes_bid?: { close_dollars?: string | null };
  yes_ask?: { close_dollars?: string | null };
  volume_fp?: string;
}

async function kalshi<T>(path: string, revalidate: number): Promise<T | null> {
  try {
    const res = await fetch(`${KALSHI}${path}`, { headers: { Accept: 'application/json' }, next: { revalidate } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const mk = await kalshi<{ market: { event_ticker: string; open_time: string } }>(`/markets/${encodeURIComponent(id)}`, 300);
  if (!mk) return NextResponse.json({ history: [], estimated: false, error: 'Market not found' }, { status: 404 });

  const ev = await kalshi<{ event: { series_ticker: string } }>(`/events/${encodeURIComponent(mk.market.event_ticker)}`, 3600);
  const series = ev?.event.series_ticker ?? id.split('-')[0];

  const now = Math.floor(Date.now() / 1000);
  const opened = Math.floor(Date.parse(mk.market.open_time) / 1000) || now - 90 * 86400;
  const start = Math.max(opened, now - 90 * 86400);
  // Daily candles for long histories, hourly for markets younger than a week.
  const interval = now - start > 7 * 86400 ? 1440 : 60;

  const data = await kalshi<{ candlesticks: Candle[] }>(
    `/series/${encodeURIComponent(series)}/markets/${encodeURIComponent(id)}/candlesticks?start_ts=${start}&end_ts=${now}&period_interval=${interval}`,
    interval === 1440 ? 900 : 300,
  );
  if (!data) return NextResponse.json({ history: [], estimated: false, error: 'History unavailable' }, { status: 502 });

  const history = data.candlesticks
    .map(c => {
      // Last traded close; fall back to the bid/ask midpoint on days with no trades.
      const close = c.price?.close_dollars ? parseFloat(c.price.close_dollars) : null;
      const bid = c.yes_bid?.close_dollars ? parseFloat(c.yes_bid.close_dollars) : null;
      const ask = c.yes_ask?.close_dollars ? parseFloat(c.yes_ask.close_dollars) : null;
      const p = close ?? (bid != null && ask != null ? (bid + ask) / 2 : null);
      return p == null ? null : { t: c.end_period_ts, p, v: c.volume_fp ? parseFloat(c.volume_fp) : 0 };
    })
    .filter((x): x is { t: number; p: number; v: number } => x !== null);

  return NextResponse.json({ history, interval, estimated: false, source: 'Kalshi' });
}
