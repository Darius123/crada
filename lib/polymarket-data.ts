/* Polymarket Data API v2 adapter.
 * v1 (data-api.polymarket.com/{leaderboard,activity,positions}) was retired (HTTP 410).
 * These helpers call v2 and return the v1 camelCase shapes the UI already expects.
 * Docs: https://docs.polymarket.com/api-reference/data-api/overview
 */

const BASE = 'https://data-api.polymarket.com/v2';

type Row = Record<string, unknown>;

async function getData(path: string, revalidate = 60): Promise<Row[]> {
  const res = await fetch(`${BASE}${path}`, { headers: { Accept: 'application/json' }, next: { revalidate } });
  if (!res.ok) throw new Error(`Polymarket ${path.split('?')[0]} returned ${res.status}`);
  const body = (await res.json()) as { data?: Row[] };
  return body.data ?? [];
}

const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
function camelize(r: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(r)) out[camel(k)] = v;
  return out;
}

export async function getLeaderboard(timePeriod: string, orderBy: string, limit: number) {
  const sortBy = orderBy.toUpperCase().startsWith('VOL') ? 'VOLUME' : 'PNL';
  const rows = await getData(`/leaderboard?timePeriod=${encodeURIComponent(timePeriod)}&sort_by=${sortBy}&limit=${limit}`);
  return rows.map(r => ({
    rank: String(r.rank ?? ''),
    proxyWallet: String(r.user_id ?? ''),
    userName: String(r.user_name ?? ''),
    xUsername: String(r.x_username ?? ''),
    verifiedBadge: Boolean(r.verified),
    vol: Number(r.volume ?? 0),
    pnl: Number(r.pnl ?? 0),
    profileImage: String(r.profile_image ?? ''),
  }));
}

export async function getActivity(user: string, limit: number) {
  const rows = await getData(`/activity?user=${encodeURIComponent(user)}&limit=${limit}`);
  return rows.map(r => {
    const c = camelize(r);
    return { ...c, asset: r.token_id, usdcSize: Number(r.usdc_size ?? 0) };
  });
}

export async function getPositions(user: string, limit: number) {
  const rows = await getData(`/positions?user=${encodeURIComponent(user)}&limit=${limit}`);
  return rows.map(r => {
    const c = camelize(r);
    return {
      ...c,
      asset: r.token_id,
      size: Number(r.current_size ?? 0),
      avgPrice: Number(r.avg_price ?? 0),
      initialValue: Number(r.entry_cost_usdc ?? 0),
      currentValue: Number(r.current_value ?? 0),
      curPrice: Number(r.current_price ?? 0),
      cashPnl: Number(r.unrealized_pnl ?? 0),
      percentPnl: Number(r.percent_pnl ?? 0),
      realizedPnl: Number(r.realized_pnl ?? 0),
      totalBought: Number(r.total_size ?? 0),
      endDate: r.end_date,
      eventSlug: r.event_slug,
    };
  });
}
