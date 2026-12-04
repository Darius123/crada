import { NextRequest, NextResponse } from 'next/server';
import { getActivity, getPositions } from '@/lib/polymarket-data';

export async function GET(req: NextRequest, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;

  try {
    const [activity, positions] = await Promise.all([
      getActivity(address, 50).catch(() => []),
      getPositions(address, 50).catch(() => []),
    ]);

    return NextResponse.json({ activity, positions });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ activity: [], positions: [] }, { status: 500 });
  }
}
