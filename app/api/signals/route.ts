import { NextResponse } from 'next/server';
import { getSignals } from '@/lib/signals';

// Real, measured signals only: see lib/signals.ts for each rule.
export async function GET() {
  try {
    return NextResponse.json(await getSignals());
  } catch (err) {
    console.error(err);
    return NextResponse.json({ signals: [], error: 'Failed to load signals' }, { status: 502 });
  }
}
