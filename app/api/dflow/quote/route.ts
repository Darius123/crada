import { NextResponse } from 'next/server';

// Server-side proxy to DFlow's Trade API.
// - DFLOW_API_KEY set → production endpoint (needed for prediction-market outcome tokens).
// - No key → DFlow's keyless dev endpoint (rate-limited; spot swaps only).
// `?endpoint=order-status&signature=…` routes to /order-status; everything else to /order.
const KEY = process.env.DFLOW_API_KEY;
const BASE = KEY ? 'https://quote-api.dflow.net' : 'https://dev-quote-api.dflow.net';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const endpoint = searchParams.get('endpoint') === 'order-status' ? 'order-status' : 'order';
  searchParams.delete('endpoint');

  try {
    const res = await fetch(`${BASE}/${endpoint}?${searchParams.toString()}`, {
      headers: KEY ? { 'x-api-key': KEY, Accept: 'application/json' } : { Accept: 'application/json' },
      cache: 'no-store',
    });
    const text = await res.text();

    if (!res.ok) {
      let detail = text;
      try { detail = JSON.parse(text).msg ?? text; } catch { /* plain text body */ }
      const error =
        res.status === 403 || /route_not_found/i.test(text)
          ? KEY
            ? 'No on-chain route for this market right now. Try a smaller size or another market.'
            : 'On-chain trading is not enabled yet (missing DFLOW_API_KEY).'
          : detail || `DFlow returned ${res.status}`;
      return NextResponse.json({ error, status: res.status }, { status: res.status });
    }

    return new NextResponse(text, { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'DFlow unreachable' }, { status: 502 });
  }
}
