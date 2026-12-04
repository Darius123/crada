import { NextResponse } from 'next/server';
import { isAllowed } from '@/lib/allowlist';

export const dynamic = 'force-dynamic';

/** Is this signed-in account (any of its emails or wallets) on the private-beta allowlist? */
export async function POST(req: Request) {
  try {
    const { ids } = await req.json() as { ids?: unknown };
    const list = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string').slice(0, 20) : [];
    return NextResponse.json({ ok: await isAllowed(list) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ ok: false, error: 'unavailable' }, { status: 503 });
  }
}
