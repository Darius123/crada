import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { GATE_COOKIE, signGate } from '@/lib/gate';

export const dynamic = 'force-dynamic';

const DAYS_30 = 30 * 86400;

/** Hackathon judges: /judge?code=<JUDGE_CODE> opens the private beta in this browser for 30 days. */
export async function GET(req: NextRequest) {
  const want = process.env.JUDGE_CODE ?? '';
  const got = req.nextUrl.searchParams.get('code') ?? '';
  const ok = want.length >= 8 && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
  if (!ok) return NextResponse.redirect(new URL('/', req.url));
  const res = NextResponse.redirect(new URL('/markets', req.url));
  const opts = { secure: true, sameSite: 'lax' as const, path: '/', maxAge: DAYS_30 };
  res.cookies.set(GATE_COOKIE, await signGate('judge', undefined, DAYS_30), { ...opts, httpOnly: true });
  res.cookies.set('crada_judge', '1', opts); // readable by the app shell; grants nothing on its own
  return res;
}
