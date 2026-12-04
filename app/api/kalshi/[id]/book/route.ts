import { NextResponse } from 'next/server';

// Order book depth and the latest trades for one Kalshi market (public API, no key).
const KALSHI = 'https://api.elections.kalshi.com/trade-api/v2';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = encodeURIComponent(id);
  try {
    const [b, tr] = await Promise.all([
      fetch(`${KALSHI}/markets/${t}/orderbook?depth=8`, { next: { revalidate: 10 } }).then(r => (r.ok ? r.json() : null)),
      fetch(`${KALSHI}/markets/trades?ticker=${t}&limit=12`, { next: { revalidate: 10 } }).then(r => (r.ok ? r.json() : null)),
    ]);
    const ob = b?.orderbook_fp ?? {};
    const lv = (x: [string, string][] | undefined) => (x ?? []).map(([p, q]) => [parseFloat(p), parseFloat(q)] as [number, number]);
    return NextResponse.json({
      yes: lv(ob.yes_dollars), // YES bids, ascending price
      no: lv(ob.no_dollars),   // NO bids, ascending price (YES ask = 1 − NO bid)
      trades: (tr?.trades ?? []).map((x: { created_time: string; taker_side: string; yes_price_dollars: string; count_fp: string }) => ({
        t: x.created_time, side: x.taker_side, yes: parseFloat(x.yes_price_dollars), n: parseFloat(x.count_fp),
      })),
    });
  } catch {
    return NextResponse.json({ yes: [], no: [], trades: [] }, { status: 502 });
  }
}
