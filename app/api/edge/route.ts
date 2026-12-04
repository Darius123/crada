import { NextResponse } from 'next/server';
import { getEdgeData } from '@/lib/edge-data';

export async function GET(req: Request) {
  const ticker = new URL(req.url).searchParams.get('ticker');
  try {
    const { assets, markets } = await getEdgeData();

    if (ticker) {
      const one = markets.find(m => m.ticker === ticker);
      return one
        ? NextResponse.json({ market: one, asset: assets[one.asset], source: 'CoinGecko API' })
        : NextResponse.json({ market: null }, { status: 404 });
    }

    return NextResponse.json({
      updatedAt: new Date().toISOString(),
      model: 'Zero-drift lognormal on CoinGecko spot + 90-day realised volatility',
      source: 'CoinGecko API',
      assets,
      markets,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Edge engine failed';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
