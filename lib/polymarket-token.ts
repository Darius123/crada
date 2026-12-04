/* Resolve a Crada Polymarket id (a market id, or "event_<id>" for multi-outcome events) to the
 * YES token of the market to chart: the market itself, or the event's leading outcome. */
const GAMMA = 'https://gamma-api.polymarket.com';

interface GammaMarket { id: string; clobTokenIds?: string; outcomePrices?: string; conditionId?: string; groupItemTitle?: string; question?: string; closed?: boolean }

export async function resolveYesToken(id: string): Promise<{ token: string; conditionId?: string; label?: string } | null> {
  try {
    if (id.startsWith('event_')) {
      const res = await fetch(`${GAMMA}/events/${id.slice(6)}`, { next: { revalidate: 300 } });
      if (!res.ok) return null;
      const ev = (await res.json()) as { markets?: GammaMarket[] };
      const open = (ev.markets ?? []).filter(m => !m.closed && m.clobTokenIds);
      const yes = (m: GammaMarket) => { try { return parseFloat(JSON.parse(m.outcomePrices ?? '[]')[0]) || 0; } catch { return 0; } };
      const lead = open.sort((a, b) => yes(b) - yes(a))[0];
      if (!lead) return null;
      return { token: JSON.parse(lead.clobTokenIds!)[0], conditionId: lead.conditionId, label: lead.groupItemTitle || lead.question };
    }
    const res = await fetch(`${GAMMA}/markets?id=${encodeURIComponent(id)}`, { next: { revalidate: 3600 } });
    const data = await res.json();
    const m: GammaMarket | undefined = Array.isArray(data) ? data[0] : data;
    const token = m?.clobTokenIds ? JSON.parse(m.clobTokenIds)[0] : null;
    return token ? { token, conditionId: m!.conditionId } : null;
  } catch {
    return null;
  }
}
