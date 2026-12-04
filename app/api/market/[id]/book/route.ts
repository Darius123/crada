import { NextResponse } from 'next/server';
import { resolveYesToken } from '@/lib/polymarket-token';

// Polymarket order book (YES token) and recent trades — public CLOB and data APIs.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tok = await resolveYesToken(id);
  if (!tok) return NextResponse.json({ bids: [], asks: [], trades: [], outcome: null });
  try {
    const [book, tr] = await Promise.all([
      fetch(`https://clob.polymarket.com/book?token_id=${tok.token}`, { next: { revalidate: 10 } }).then(r => (r.ok ? r.json() : null)),
      tok.conditionId
        ? fetch(`https://data-api.polymarket.com/v2/trades?condition=${tok.conditionId}&limit=12`, { next: { revalidate: 10 } }).then(r => (r.ok ? r.json() : null))
        : null,
    ]);
    const lv = (x: { price: string; size: string }[] | undefined) => (x ?? []).map(l => [parseFloat(l.price), parseFloat(l.size)] as [number, number]);
    const bids = lv(book?.bids).sort((a, b) => b[0] - a[0]).slice(0, 8);
    const asks = lv(book?.asks).sort((a, b) => a[0] - b[0]).slice(0, 8);
    const trades = ((tr?.data ?? []) as { timestamp: number; side: string; outcome: string; price: number; size: number }[])
      .map(t => ({ t: t.timestamp, side: t.side, outcome: t.outcome, price: t.price, usd: t.size * t.price }));
    return NextResponse.json({ bids, asks, trades, outcome: tok.label ?? null });
  } catch {
    return NextResponse.json({ bids: [], asks: [], trades: [], outcome: tok.label ?? null }, { status: 502 });
  }
}
