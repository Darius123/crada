import { NextResponse } from 'next/server';
import { runKeeper } from '@/lib/pmamm/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Settle expired markets and open new ones. Called hourly by a Netlify scheduled function. */
export async function POST(req: Request) {
  if (!process.env.ADMIN_SECRET || req.headers.get('x-keeper-secret') !== process.env.ADMIN_SECRET) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const create = new URL(req.url).searchParams.get('create') !== '0';
  try {
    return NextResponse.json(await runKeeper({ create }));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'keeper failed' }, { status: 500 });
  }
}
