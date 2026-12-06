'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { usePrivy } from '@privy-io/react-auth';
import Landing from '@/app/components/landing/Landing';

/** Landing page. Anyone can sign up; signing in takes you into the terminal (which needs an account). */
export default function Home() {
  const router = useRouter();
  const { login, authenticated, ready } = usePrivy();
  useEffect(() => { if (ready && authenticated) router.replace('/markets'); }, [ready, authenticated, router]);
  return <Landing onEnter={authenticated ? () => router.push('/markets') : login} />;
}
