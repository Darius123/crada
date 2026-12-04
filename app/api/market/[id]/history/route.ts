import { NextResponse } from 'next/server';
import { resolveYesToken } from '@/lib/polymarket-token';

// Real price history from Polymarket's CLOB. For multi-outcome events, the leading outcome.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const tok = await resolveYesToken(id);
    if (!tok) return NextResponse.json({ history: [] });
    const res = await fetch(`https://clob.polymarket.com/prices-history?market=${tok.token}&interval=1m&fidelity=60`, { next: { revalidate: 300 } });
    const data = await res.json();
    const history: { t: number; p: number }[] = data.history ?? [];
    const step = Math.ceil(history.length / 200);
    return NextResponse.json({ history: step > 1 ? history.filter((_, i) => i % step === 0 || i === history.length - 1) : history, outcome: tok.label ?? null });
  } catch {
    return NextResponse.json({ history: [] });
  }
}
