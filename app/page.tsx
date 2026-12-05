'use client';

import { useRouter } from 'next/navigation';
import Landing from '@/app/components/landing/Landing';

/** Crada is public: the landing page leads straight into the terminal. Sign-in is only needed for wallet features. */
export default function Home() {
  const router = useRouter();
  return <Landing onEnter={() => router.push('/markets')} />;
}
