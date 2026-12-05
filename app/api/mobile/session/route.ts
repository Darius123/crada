import { NextResponse } from 'next/server';
import { issueSession, verifySignIn } from '@/lib/mobile-auth';

/** { wallet, message, signature (base64) } → { token } when the wallet really signed the sign-in message. */
export async function POST(req: Request) {
  const { wallet, message, signature } = (await req.json().catch(() => ({}))) as { wallet?: string; message?: string; signature?: string };
  if (!wallet || !message || !signature) return NextResponse.json({ error: 'wallet, message and signature required' }, { status: 400 });
  try {
    if (!verifySignIn(wallet, message, signature)) return NextResponse.json({ error: 'signature check failed' }, { status: 401 });
    return NextResponse.json({ token: issueSession(wallet) });
  } catch {
    return NextResponse.json({ error: 'could not verify' }, { status: 400 });
  }
}
