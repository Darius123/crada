'use client';

import { Suspense } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import Landing from '@/app/components/landing/Landing';
import MarketsScreen from '@/app/components/terminal/MarketsScreen';

export default function Home() {
  const { login, authenticated, ready } = usePrivy();

  if (!ready) {
    return (
      <div style={{ minHeight: '100vh', background: '#000', display: 'grid', placeItems: 'center' }}>
        <div className="w-6 h-6 rounded-full border-2 animate-spin" style={{ borderColor: '#7C3AED', borderTopColor: 'transparent' }} />
      </div>
    );
  }

  if (!authenticated) return <Landing onEnter={login} />;

  return (
    <Suspense>
      <MarketsScreen />
    </Suspense>
  );
}
