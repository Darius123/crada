import { NextResponse } from 'next/server';
import { getMarket } from '@/lib/kalshi';

// One Kalshi market (Kalshi public API).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await getMarket(id);
  return m ? NextResponse.json(m) : NextResponse.json({ error: 'Market not found' }, { status: 404 });
}
