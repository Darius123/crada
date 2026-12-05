import { NextResponse } from 'next/server';
import { submitSigned } from '@/lib/pmamm/mobile';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** { tx: base64 signed transaction } → submitted to devnet and confirmed. */
export async function POST(req: Request) {
  const { tx } = (await req.json().catch(() => ({}))) as { tx?: string };
  if (!tx) return NextResponse.json({ error: 'tx required' }, { status: 400 });
  try {
    return NextResponse.json({ signature: await submitSigned(tx) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'send failed' }, { status: 400 });
  }
}
