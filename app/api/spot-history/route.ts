import { NextResponse } from 'next/server';
import { ASSET_IDS, type Asset } from '@/lib/edge';
import { getHistory } from '@/lib/coingecko';

// Daily price history for BTC / ETH / SOL (CoinGecko).
export async function GET(req: Request) {
  const asset = (new URL(req.url).searchParams.get('asset') ?? 'BTC').toUpperCase() as Asset;
  if (!ASSET_IDS[asset]) return NextResponse.json({ error: 'Unknown asset' }, { status: 400 });
  try {
    return NextResponse.json({ asset, history: await getHistory(ASSET_IDS[asset], 90), source: 'CoinGecko API' });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'History unavailable' }, { status: 502 });
  }
}
