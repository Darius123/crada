import { NextRequest, NextResponse } from 'next/server';
import { getSubscription } from '@/lib/redis';

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId) return NextResponse.json({ plan: 'free' });

  const sub = await getSubscription(userId);

  // Solana one-time payments grant access for a fixed window. Once it lapses,
  // the user is back on free until they pay again. (Card subs have no expiresAt.)
  if (sub?.expiresAt && Date.now() > sub.expiresAt) {
    return NextResponse.json({ plan: 'free', subscription: { ...sub, plan: 'free', expired: true } });
  }

  return NextResponse.json({ plan: sub?.plan ?? 'free', subscription: sub ?? null });
}
