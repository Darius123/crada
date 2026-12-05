import { NextResponse } from 'next/server';
import { getActivity, getPositions } from '@/lib/polymarket-data';

// Crada mobile: one Polymarket trader's open positions and recent trades.
export async function GET(_req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return NextResponse.json({ error: 'bad address' }, { status: 400 });
  const [activity, positions] = await Promise.all([getActivity(address, 30).catch(() => []), getPositions(address, 30).catch(() => [])]);
  return NextResponse.json({ activity, positions }, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
