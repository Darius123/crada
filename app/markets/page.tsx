import { Suspense } from 'react';
import MarketsScreen from '@/app/components/terminal/MarketsScreen';

// Public entry to the terminal (no sign-in needed to browse markets).
export default function MarketsPage() {
  return <Suspense><MarketsScreen /></Suspense>;
}
