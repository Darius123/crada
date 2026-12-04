'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { usePrivy } from '@privy-io/react-auth';
import { Space_Grotesk } from 'next/font/google';

const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], weight: ['400', '500', '600', '700'] });

export type NavKey = 'Markets' | 'Signals' | 'Edge' | 'Leaderboard' | 'Portfolio';

/** Single source of truth for app navigation — add new tabs here. */
export const NAV_ITEMS: { label: NavKey; short: string; path: string; icon: string }[] = [
  { label: 'Markets', short: 'Markets', path: '/', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
  { label: 'Signals', short: 'Signals', path: '/signals', icon: 'M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z' },
  { label: 'Edge', short: 'Edge', path: '/edge', icon: 'M13 7h8m0 0v8m0-8l-8 8-4-4-6 6' },
  { label: 'Leaderboard', short: 'Board', path: '/leaderboard', icon: 'M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z' },
  { label: 'Portfolio', short: 'Portfolio', path: '/', icon: 'M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3' },
];

/** Header + left sidebar + mobile bottom nav, matching the Signals/Leaderboard layout. */
export default function AppShell({ active, children }: { active: NavKey; children: ReactNode }) {
  const router = useRouter();
  const { login, logout, authenticated, user } = usePrivy();

  const go = (item: (typeof NAV_ITEMS)[number]) => {
    if (item.label === 'Portfolio') {
      try { sessionStorage.setItem('crada_tab', 'Portfolio'); } catch { /* storage blocked */ }
    }
    router.push(item.path);
  };

  const sol = user?.linkedAccounts?.find(a => a.type === 'wallet' && 'chainType' in a && a.chainType === 'solana') as { address?: string } | undefined;
  const addr = sol?.address ?? user?.email?.address;

  return (
    <div className={`${spaceGrotesk.className} min-h-screen text-white`} style={{ background: '#050505' }}>
      <header className="fixed top-0 w-full z-50 flex items-center justify-between px-4 md:px-6 h-16 border-b"
        style={{ background: 'rgba(5,5,5,0.90)', backdropFilter: 'blur(24px)', borderBottomColor: 'rgba(255,255,255,0.10)' }}>
        <button onClick={() => router.push('/')} className="flex items-center" aria-label="Crada home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/crada-logo.png" alt="Crada" style={{ height: '56px', width: 'auto', objectFit: 'contain' }} />
        </button>
        <div className="flex items-center gap-2 md:gap-3">
          <div className="flex items-center gap-1.5 text-xs px-3 py-1 rounded-full" style={{ color: '#4de082', border: '1px solid rgba(77,224,130,0.30)' }}>
            <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: '#4de082' }} />
            Live
          </div>
          {authenticated ? (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline text-xs px-3 py-1.5 rounded-full" style={{ color: '#c4b5fd', border: '1px solid rgba(124,58,237,0.20)', background: 'rgba(124,58,237,0.05)' }}>
                {addr ? addr.slice(0, 4) + '...' + addr.slice(-4) : 'Connected'}
              </span>
              <button onClick={logout} className="text-xs px-3 py-1.5 rounded-full transition-all hover:text-white" style={{ color: 'rgba(255,255,255,0.4)', border: '1px solid rgba(255,255,255,0.10)' }}>
                Sign out
              </button>
            </div>
          ) : (
            <button onClick={login} className="text-xs px-4 py-1.5 rounded-full font-bold text-white" style={{ background: '#7C3AED' }}>
              Sign in
            </button>
          )}
        </div>
      </header>

      <aside className="hidden md:flex flex-col fixed left-0 w-64"
        style={{ top: '64px', height: 'calc(100vh - 64px)', background: 'rgba(0,0,0,0.40)', backdropFilter: 'blur(32px)', borderRight: '1px solid rgba(255,255,255,0.10)', zIndex: 40 }}>
        <div className="p-6" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <p className="text-xs font-bold uppercase tracking-widest text-white">Intelligence</p>
          <p className="text-[10px] font-bold uppercase tracking-widest mt-0.5" style={{ color: 'rgba(124,58,237,0.6)' }}>V0.1-ALPHA</p>
        </div>
        <nav className="flex-1 py-4">
          {NAV_ITEMS.map(item => {
            const isActive = item.label === active;
            return (
              <button key={item.label} onClick={() => go(item)}
                className="w-full flex items-center gap-3 px-6 py-3 text-left transition-all"
                style={{
                  color: isActive ? '#7C3AED' : 'rgba(255,255,255,0.4)',
                  background: isActive ? 'rgba(124,58,237,0.10)' : 'transparent',
                  borderRight: isActive ? '2px solid #7C3AED' : '2px solid transparent',
                  fontSize: '10px', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase',
                }}>
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                </svg>
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="p-6">
          <button onClick={() => router.push('/pricing')}
            className="w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all hover:bg-[#7C3AED] hover:text-white"
            style={{ border: '1px solid rgba(124,58,237,0.40)', color: '#c4b5fd' }}>
            Upgrade to Pro
          </button>
        </div>
      </aside>

      <main className="pt-24 pb-28 md:pb-12 px-4 sm:px-6 md:pl-72 md:pr-10 min-h-screen">{children}</main>

      <nav className="md:hidden fixed bottom-6 left-4 right-4 z-50 flex justify-around items-center py-4"
        style={{ background: 'rgba(0,0,0,0.60)', backdropFilter: 'blur(20px)', borderRadius: '16px' }}>
        {NAV_ITEMS.map(item => (
          <button key={item.label} onClick={() => go(item)} className="flex flex-col items-center gap-1"
            style={{ color: item.label === active ? '#7C3AED' : 'rgba(255,255,255,0.4)' }}>
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
            </svg>
            <span className="text-[10px] font-bold uppercase">{item.short}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
