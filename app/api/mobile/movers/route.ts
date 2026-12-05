import { NextResponse } from 'next/server';
import { movers } from '@/lib/mobile-movers';

// Crada mobile home: the day's biggest moves with their likely cause.
export async function GET() {
  const data = await movers();
  return NextResponse.json({ ...data, updatedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'public, max-age=120' } });
}
