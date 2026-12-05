'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { usePrivy, useIdentityToken } from '@privy-io/react-auth';
import { Public_Sans, IBM_Plex_Mono } from 'next/font/google';
import '@/app/terminal.css';

const ui = Public_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-ui' });
const num = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-num' });

export type NavKey = 'Markets' | 'Signals' | 'Edge' | 'pm-AMM' | 'Leaderboard' | 'Portfolio';

const ICONS: Record<NavKey, string> = {
  Markets: 'M4 19V9m6 10V5m6 14v-7m4 7H3',
  Signals: 'M3 12h4l2-6 4 12 2-6h6',
  Edge: 'M4 18 10 12l4 4 6-8M15 8h5v5',
  'pm-AMM': 'M4 20c4 0 6-16 16-16M4 4v16h16',
  Leaderboard: 'M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0V4Z',
  Portfolio: 'M4 7h16v12H4zM9 7V5h6v2M4 12h16',
};

/** Single source of truth for app navigation. */
export const NAV: { label: NavKey; path: string }[] = [
  { label: 'Markets', path: '/markets' },
  { label: 'Signals', path: '/signals' },
  { label: 'Edge', path: '/edge' },
  { label: 'pm-AMM', path: '/pmamm' },
  { label: 'Leaderboard', path: '/leaderboard' },
  { label: 'Portfolio', path: '/portfolio' },
];

/** Terminal shell: icon rail, top bar (breadcrumb, search, live, wallet), canvas. */
export default function AppShell({ active, crumb, children }: { active: NavKey | null; crumb: ReactNode; children: ReactNode }) {
  const router = useRouter();
  const { login, logout: privyLogout, authenticated, ready, user } = usePrivy();
  const { identityToken } = useIdentityToken();
  // sign out of Privy and drop the private-beta cookie
  const logout = () => fetch('/api/access/session', { method: 'DELETE' }).catch(() => {}).then(() => privyLogout());
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState(false);
  // side menu: collapsed icons by default, the Crada logo toggles labels (remembered per browser)
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => { try { setWide(localStorage.getItem('crada-rail') === 'wide'); } catch { /* storage blocked */ } }, 0);
    return () => clearTimeout(t);
  }, []);
  const toggleRail = () => setWide(w => { const n = !w; try { localStorage.setItem('crada-rail', n ? 'wide' : 'narrow'); } catch { /* storage blocked */ } return n; });
  // private beta: null = checking, true = allowlisted, false = not on the list
  const [access, setAccess] = useState<boolean | null>(null);
  const [checkedFor, setCheckedFor] = useState<string | null>(null);

  // Judges open /judge?code=…; it sets a crada_judge flag next to the gate cookie (null = not read yet).
  const [judge, setJudge] = useState<boolean | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setJudge(/(?:^|; )crada_judge=1/.test(document.cookie)), 0);
    return () => clearTimeout(t);
  }, []);

  // The terminal is members-only: signed-out visitors go back to the landing page.
  useEffect(() => { if (ready && !authenticated && judge === false) router.replace('/'); }, [ready, authenticated, judge, router]);

  // Every email and wallet linked to this account (shown on the private-beta screen).
  const ids = (user?.linkedAccounts ?? []).flatMap(a => {
    const x = a as { address?: string; email?: string };
    return [x.address, x.email].filter((v): v is string => !!v);
  });
  // The server checks Privy's signed identity token against the allowlist and sets the gate cookie.
  const idKey = identityToken ?? '';
  useEffect(() => {
    if (!authenticated || !idKey) return;
    let cancelled = false;
    const attempt = (n: number) => fetch('/api/access/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: idKey }) })
      .then(r => {
        if (cancelled) return;
        if (r.ok || r.status === 403 || n >= 3) { setAccess(r.ok); setCheckedFor(idKey); return; }
        setTimeout(() => { if (!cancelled) attempt(n + 1); }, 1500 * (n + 1)); // verification hiccup: retry
      })
      .catch(() => { if (!cancelled) { if (n < 3) setTimeout(() => attempt(n + 1), 1500 * (n + 1)); else { setAccess(false); setCheckedFor(idKey); } } });
    attempt(0);
    return () => { cancelled = true; };
  }, [authenticated, idKey]);
  // No identity token shortly after sign-in means it can't be verified: treat as not on the list.
  useEffect(() => {
    if (!ready || !authenticated || idKey) return;
    const t = setTimeout(() => { setAccess(false); setCheckedFor(''); }, 6000);
    return () => clearTimeout(t);
  }, [ready, authenticated, idKey]);

  if (!judge && ready && authenticated && checkedFor === idKey && access === false) {
    return (
      <div className={`terminal ${ui.variable} ${num.variable}`} style={{ display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="card" style={{ maxWidth: 420, padding: 28, textAlign: 'center' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/crada-icon.png" alt="Crada" width={40} height={40} style={{ margin: '0 auto 16px' }} />
          <h1 style={{ fontSize: 20, fontWeight: 600 }}>Crada is in private beta</h1>
          <p className="muted" style={{ marginTop: 8 }}>
            The terminal is open to invited members only for now. You&apos;re signed in as <b>{user?.email?.address ?? (ids[0] ? `${ids[0].slice(0, 4)}…${ids[0].slice(-4)}` : 'this account')}</b>, which isn&apos;t on the list yet.
          </p>
          <p className="muted" style={{ marginTop: 8 }}>Follow <a href="https://x.com/CradaHQ" target="_blank" rel="noreferrer" style={{ color: 'var(--text)', textDecoration: 'underline' }}>@CradaHQ</a> for access.</p>
          <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
            <button className="btn wide" onClick={() => { logout().then(() => router.replace('/')); }}>Sign out</button>
            <Link className="btn wide primary" href="/">Back home</Link>
          </div>
        </div>
      </div>
    );
  }

  if (judge === null || (!judge && (!ready || !authenticated || checkedFor !== idKey || access !== true))) {
    return (
      <div className={`terminal ${ui.variable} ${num.variable}`} style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ width: 24, height: 24, borderRadius: '50%', border: '2px solid #7c3aed', borderTopColor: 'transparent' }} className="animate-spin" aria-label="Loading" />
      </div>
    );
  }

  const sol = user?.linkedAccounts?.find(a => a.type === 'wallet' && 'chainType' in a && a.chainType === 'solana') as { address?: string } | undefined;
  const who = sol?.address ? `${sol.address.slice(0, 4)}…${sol.address.slice(-4)}` : user?.email?.address ?? 'Connected';

  return (
    <div className={`terminal ${ui.variable} ${num.variable} ${wide ? 'rail-wide' : ''}`}>
      <nav className="rail" aria-label="Crada">
        <button className="mark" onClick={toggleRail} aria-expanded={wide} aria-label={wide ? 'Collapse menu' : 'Expand menu'} title={wide ? 'Collapse menu' : 'Expand menu'}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={wide ? '/crada-logo.png' : '/crada-icon.png'} alt="Crada" height={30} style={wide ? { height: 64, width: 'auto', margin: '-17px 0' } : { height: 30, width: 'auto' }} />
        </button>
        {NAV.map(n => (
          <Link key={n.label} href={n.path} aria-label={n.label} aria-current={n.label === active ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[n.label]} /></svg>
            <span className="tip">{n.label}</span>
          </Link>
        ))}
        <div className="bottom">
          <div className="sep" />
          <Link href="/pricing" aria-label="Plans">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7L12 3z" /></svg>
            <span className="tip">Plans</span>
          </Link>
        </div>
      </nav>

      <header className="top">
        <div className="crumb">{crumb}</div>
        <form className="search" role="search" onSubmit={e => { e.preventDefault(); if (q.trim()) router.push(`/markets?q=${encodeURIComponent(q.trim())}`); }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></svg>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search markets" aria-label="Search markets" />
          <kbd>↵</kbd>
        </form>
        <div className="right">
          {authenticated ? (
            <div className="acct">
              <button className="wallet" onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-haspopup="menu"><i /><span className="num">{who}</span></button>
              {menu && (
                <>
                  <div className="acct-scrim" onClick={() => setMenu(false)} aria-hidden="true" />
                  <div className="acct-menu" role="menu" onKeyDown={e => { if (e.key === 'Escape') setMenu(false); }}>
                    {user?.email?.address ? <div className="acct-id">{user.email.address}</div> : null}
                    <Link role="menuitem" href="/portfolio" onClick={() => setMenu(false)}>Portfolio</Link>
                    <Link role="menuitem" href="/pricing" onClick={() => setMenu(false)}>Plans</Link>
                    <button role="menuitem" onClick={() => { setMenu(false); logout().then(() => router.replace('/')); }}>Sign out</button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <button className="btn primary" onClick={login}>Sign in</button>
          )}
        </div>
      </header>

      <main className="canvas">{children}</main>
    </div>
  );
}
