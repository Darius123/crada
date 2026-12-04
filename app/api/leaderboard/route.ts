import { NextRequest, NextResponse } from 'next/server';
import { getLeaderboard } from '@/lib/polymarket-data';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const timePeriod = searchParams.get('timePeriod') ?? 'DAY';
  const orderBy = searchParams.get('orderBy') ?? 'PNL';
  const limit = Math.min(100, parseInt(searchParams.get('limit') ?? '100', 10) || 100);

  try {
    return NextResponse.json(await getLeaderboard(timePeriod, orderBy, limit));
  } catch (err) {
    console.error(err);
    return NextResponse.json([], { status: 502 });
  }
}
