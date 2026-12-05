import { NextResponse } from 'next/server';
import { ATTRIBUTION, coinDetail } from '@/lib/mobile';

export const revalidate = 60;
const DAYS = [1, 7, 30, 365];

/** Public: one coin's details + price chart for the Crada Android app. ?days=1|7|30|365 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9-]{1,80}$/.test(id)) return NextResponse.json({ error: 'bad id' }, { status: 400 });
  const days = Number(new URL(req.url).searchParams.get('days') ?? 7);
  if (!DAYS.includes(days)) return NextResponse.json({ error: 'days must be 1, 7, 30 or 365' }, { status: 400 });
  try {
    return NextResponse.json({ ...(await coinDetail(id, days)), days, attribution: ATTRIBUTION, updatedAt: Date.now() }, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch (e) {
    return NextResponse.json({ error: 'coin unavailable', detail: String(e) }, { status: 502 });
  }
}
