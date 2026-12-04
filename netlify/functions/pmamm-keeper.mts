// Runs at 5 past every hour: settles expired Crada pm-AMM markets (CoinGecko price, proof in an on-chain memo)
// and opens new ones. The work happens in /api/pmamm/keeper; this just calls it with the keeper secret.
import type { Config } from '@netlify/functions';

export default async () => {
  const site = process.env.URL ?? 'https://crada.fun';
  const call = async (q: string) => {
    const res = await fetch(`${site}/api/pmamm/keeper${q}`, { method: 'POST', headers: { 'x-keeper-secret': process.env.ADMIN_SECRET ?? '' } });
    console.log(`keeper${q} ${res.status}: ${(await res.text()).slice(0, 2000)}`);
  };
  await call('?create=0'); // settle first (each request has its own time limit)
  await call('');          // then open new markets
  return new Response(null, { status: 204 });
};

export const config: Config = { schedule: '5 * * * *' };
