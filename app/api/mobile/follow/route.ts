import { NextRequest, NextResponse } from 'next/server';
import { followTrader, getFollowing, unfollowTrader } from '@/lib/redis';
import { getActivity } from '@/lib/polymarket-data';
import { sessionWallet } from '@/lib/mobile-auth';

/**
 * Crada mobile follows, keyed by the phone's connected Solana wallet (`sol:<address>`).
 * GET ?wallet=  → { addresses, traders: latest trades of each }   POST/DELETE { wallet, address } + x-crada-session
 */
const SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EVM = /^0x[0-9a-fA-F]{40}$/;
const key = (w: string) => `sol:${w}`;

export async function GET(req: NextRequest) {
  const wallet = req.nextUrl.searchParams.get('wallet') ?? '';
  if (!SOL.test(wallet)) return NextResponse.json({ error: 'wallet required' }, { status: 400 });
  try {
    const addresses = await getFollowing(key(wallet));
    const traders = await Promise.all(addresses.slice(0, 20).map(async (address) => {
      const trades = ((await getActivity(address, 10).catch(() => [])) as { type?: string; name?: string; timestamp?: number }[]).filter((a) => a.type === 'TRADE');
      return { address, name: trades[0]?.name ?? null, trades };
    }));
    traders.sort((a, b) => (b.trades[0]?.timestamp ?? 0) - (a.trades[0]?.timestamp ?? 0));
    return NextResponse.json({ addresses, traders });
  } catch {
    return NextResponse.json({ error: 'storage unavailable' }, { status: 503 });
  }
}

async function change(req: NextRequest, on: boolean) {
  const { wallet, address } = (await req.json().catch(() => ({}))) as { wallet?: string; address?: string };
  if (!wallet || !SOL.test(wallet) || !address || !EVM.test(address)) return NextResponse.json({ error: 'wallet and address required' }, { status: 400 });
  if (sessionWallet(req.headers.get('x-crada-session')) !== wallet) return NextResponse.json({ error: 'sign in required' }, { status: 401 });
  try {
    await (on ? followTrader : unfollowTrader)(key(wallet), address.toLowerCase());
    return NextResponse.json({ ok: true, following: on });
  } catch {
    return NextResponse.json({ error: 'storage unavailable' }, { status: 503 });
  }
}
export const POST = (req: NextRequest) => change(req, true);
export const DELETE = (req: NextRequest) => change(req, false);
