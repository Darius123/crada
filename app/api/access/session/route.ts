import { NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { isAllowed } from '@/lib/allowlist';
import { GATE_COOKIE, GATE_TTL, gateSubject, signGate } from '@/lib/gate';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

const APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID!;
const JWKS = createRemoteJWKSet(new URL(`https://auth.privy.io/api/v1/apps/${APP_ID}/jwks.json`), { timeoutDuration: 15_000, cooldownDuration: 30_000, cacheMaxAge: 6 * 3600_000 });

/**
 * Exchange a Privy identity token for the private-beta cookie.
 * The identity token is signed by Privy and lists the account's linked emails and wallets,
 * so the allowlist check can't be faked from the browser.
 */
export async function POST(req: Request) {
  const { idToken } = await req.json().catch(() => ({})) as { idToken?: string };
  if (!idToken) return NextResponse.json({ ok: false, error: 'no_identity_token' }, { status: 401 });
  let sub: string, linked: { type?: string; address?: string; email?: string }[];
  try {
    const { payload } = await jwtVerify(idToken, JWKS, { issuer: 'privy.io', audience: APP_ID });
    sub = String(payload.sub);
    const raw = payload.linked_accounts;
    linked = typeof raw === 'string' ? JSON.parse(raw) : Array.isArray(raw) ? raw : [];
  } catch (e) {
    // a slow or failed key download is not the user's fault: tell the client to retry
    const code = (e as { code?: string })?.code ?? '';
    if (/JWKS_TIMEOUT|JWKS_NO_MATCHING_KEY|ERR_JOSE_GENERIC|fetch/i.test(code + String(e))) {
      return NextResponse.json({ ok: false, error: 'verify_unavailable' }, { status: 503 });
    }
    return NextResponse.json({ ok: false, error: 'invalid_token' }, { status: 401 });
  }
  const ids = linked.flatMap(a => [a.address, a.email]).filter((v): v is string => typeof v === 'string');
  // judges came in through /judge: signing in must not lock them out
  const judge = (await gateSubject((await cookies()).get(GATE_COOKIE)?.value)) === 'judge';
  if (judge) return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  const ok = await isAllowed(ids);
  const res = NextResponse.json({ ok }, { status: ok ? 200 : 403, headers: { 'Cache-Control': 'no-store' } });
  if (ok) res.cookies.set(GATE_COOKIE, await signGate(sub), { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: GATE_TTL });
  else res.cookies.delete(GATE_COOKIE);
  return res;
}

/** Sign out: drop the cookie. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(GATE_COOKIE);
  return res;
}
