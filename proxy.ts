import { NextResponse, type NextRequest } from 'next/server';
import { GATE_COOKIE, verifyGate } from '@/lib/gate';

/**
 * Members only: the terminal and its data need a signed-in account (any account; there is no allowlist).
 * Without the session cookie, pages redirect to "/" and API calls get 401.
 */
const PUBLIC_API = ['/api/landing', '/api/mobile/', '/api/access/session', '/api/webhook/', '/api/pmamm/keeper'];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === '/') return NextResponse.next();
  // public pages: legal (the dApp Store requires them) and Android app links
  if (['/terms', '/privacy'].includes(pathname) || pathname.startsWith('/.well-known/')) return NextResponse.next();
  if (PUBLIC_API.some(p => pathname === p || pathname.startsWith(p))) return NextResponse.next();
  if (await verifyGate(req.cookies.get(GATE_COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'members_only' }, { status: 401 });
  return NextResponse.redirect(new URL('/', req.url));
}

export const config = {
  // everything except Next internals and static files (images, fonts, icons)
  matcher: ['/((?!_next/|favicon\\.ico|icon\\.png|.*\\.(?:png|jpe?g|svg|webp|gif|ico|woff2?|ttf|css|js|map|txt|xml|html)$).*)'],
};
