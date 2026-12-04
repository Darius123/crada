'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePrivy, useIdentityToken } from '@privy-io/react-auth';
import Landing from '@/app/components/landing/Landing';

/**
 * The landing page is the only public page. Signed-in members are checked against the
 * private-beta allowlist (server sets the gate cookie) and sent on to the terminal.
 */
export default function Home() {
  const router = useRouter();
  const { login, logout, authenticated, ready, user } = usePrivy();
  const { identityToken } = useIdentityToken();
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!ready || !authenticated) return;
    let cancelled = false;
    if (!identityToken) {
      const t = setTimeout(() => { if (!cancelled) setDenied(true); }, 6000);
      return () => { cancelled = true; clearTimeout(t); };
    }
    const attempt = (n: number) => fetch('/api/access/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: identityToken }) })
      .then(async r => {
        if (cancelled) return;
        if (r.ok) { router.replace('/markets'); return; }
        if (r.status === 403) { setDenied(true); return; }        // checked, and not on the list
        if (n < 3) setTimeout(() => { if (!cancelled) attempt(n + 1); }, 1500 * (n + 1)); // verification hiccup: retry
        else setDenied(true);
      })
      .catch(() => { if (!cancelled && n < 3) setTimeout(() => attempt(n + 1), 1500 * (n + 1)); });
    attempt(0);
    return () => { cancelled = true; };
  }, [ready, authenticated, identityToken, router]);

  const signOut = () => fetch('/api/access/session', { method: 'DELETE' }).catch(() => {}).then(() => logout()).then(() => setDenied(false));

  return (
    <>
      <Landing onEnter={authenticated ? () => router.push('/markets') : login} />
      {authenticated && denied && (
        <div role="status" style={{ position: 'fixed', left: 16, right: 16, bottom: 16, zIndex: 100, margin: '0 auto', maxWidth: 560, display: 'flex', gap: 16, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', padding: '14px 16px', background: '#0b0b0d', border: '1px solid #26262b', borderRadius: 8, color: '#e8e8ea', fontSize: 14, boxShadow: '0 12px 28px rgba(0,0,0,.6)' }}>
          <span>Crada is in private beta. <b>{user?.email?.address ?? 'This account'}</b> isn&apos;t on the list yet. Follow <a href="https://x.com/CradaHQ" target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>@CradaHQ</a> for access.</span>
          <button onClick={signOut} style={{ height: 32, padding: '0 12px', border: '1px solid #3a3a41', borderRadius: 6 }}>Sign out</button>
        </div>
      )}
    </>
  );
}
