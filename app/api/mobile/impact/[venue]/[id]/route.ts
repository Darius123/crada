import { NextResponse } from 'next/server';
import { newsImpact } from '@/lib/news-impact';

// Crada mobile: each news story with how it moved each outcome (24h after it, and since).
export async function GET(_req: Request, { params }: { params: Promise<{ venue: string; id: string }> }) {
  const { venue, id } = await params;
  if (!['polymarket', 'kalshi'].includes(venue) || !/^[\w.-]{1,120}$/.test(id)) return NextResponse.json({ error: 'Bad market' }, { status: 400 });
  const data = await newsImpact(venue, id);
  return NextResponse.json(data, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
