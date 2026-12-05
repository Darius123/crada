/* CoinGecko API client — server-side only.
 * Uses the Pro/Analyst key when COINGECKO_API_KEY is set (COINGECKO_PLAN=pro|demo),
 * otherwise falls back to the public keyless API. Never expose the key to the client.
 */

const PLAN = (process.env.COINGECKO_PLAN ?? 'pro').toLowerCase();
const KEY = process.env.COINGECKO_API_KEY;

const BASE = KEY && PLAN === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';

function headers(): Record<string, string> {
  if (!KEY) return { Accept: 'application/json' };
  return PLAN === 'pro'
    ? { Accept: 'application/json', 'x-cg-pro-api-key': KEY }
    : { Accept: 'application/json', 'x-cg-demo-api-key': KEY };
}

export async function cg<T>(path: string, revalidate: number): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: headers(), next: { revalidate } });
  if (!res.ok) throw new Error(`CoinGecko ${path.split('?')[0]} returned ${res.status}`);
  return res.json() as Promise<T>;
}

export interface SpotQuote { usd: number; change24h: number }

export async function getSpot(ids: string[]): Promise<Record<string, SpotQuote>> {
  const data = await cg<Record<string, { usd: number; usd_24h_change?: number }>>(
    `/simple/price?ids=${ids.join(',')}&vs_currencies=usd&include_24hr_change=true`,
    60,
  );
  const out: Record<string, SpotQuote> = {};
  for (const id of ids) {
    if (data[id]?.usd) out[id] = { usd: data[id].usd, change24h: data[id].usd_24h_change ?? 0 };
  }
  return out;
}

/** Annualised realised volatility from daily closes over `days`. */
export async function getRealizedVol(id: string, days = 90): Promise<number> {
  const data = await cg<{ prices: [number, number][] }>(
    `/coins/${id}/market_chart?vs_currency=usd&days=${days}&interval=daily`,
    3600,
  );
  const px = data.prices.map(p => p[1]).filter(p => p > 0);
  if (px.length < 10) throw new Error(`Not enough price history for ${id}`);
  const rets: number[] = [];
  for (let i = 1; i < px.length; i++) rets.push(Math.log(px[i] / px[i - 1]));
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, r) => a + (r - mean) ** 2, 0) / (rets.length - 1);
  return Math.sqrt(variance * 365);
}

/** Daily closes for the last `days` days: [{ t: unix seconds, p: usd }]. */
export async function getHistory(id: string, days = 90): Promise<{ t: number; p: number }[]> {
  const data = await cg<{ prices: [number, number][] }>(`/coins/${id}/market_chart?vs_currency=usd&days=${days}&interval=daily`, 3600);
  return data.prices.map(([t, p]) => ({ t: Math.floor(t / 1000), p }));
}

/** Prices between two unix times (seconds). CoinGecko returns ~5-minute points under a day, hourly up to 90 days. */
export async function getRange(id: string, from: number, to: number): Promise<{ t: number; p: number }[]> {
  const data = await cg<{ prices: [number, number][] }>(`/coins/${id}/market_chart/range?vs_currency=usd&from=${Math.floor(from)}&to=${Math.ceil(to)}`, 60);
  return data.prices.map(([t, p]) => ({ t: Math.floor(t / 1000), p }));
}
