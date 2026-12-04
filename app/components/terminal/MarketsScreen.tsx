'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import AppShell from '@/app/components/AppShell';
import { TitleRow, Tabs, TextSel, GapStrip, Venue, Skeleton, Card } from '@/app/components/terminal/ui';
import { fairValue, type Asset, type EdgeMarket } from '@/lib/edge';
import type { Signal } from '@/lib/signals';
import { pct, usdK } from '@/lib/format';

interface PolyM { id: string; question: string; probability: number; outcomes?: { name: string; probability: number }[]; volume24h: number; category: string; endDate: string; image?: string }
interface KalM { id: string; question: string; event?: string; category: string; yesPct: number | null; volume24h: number; closeTime: number; image?: string }
interface Row { id: string; q: string; sub?: string; p: number; v24: number; cat: string; end: number; img?: string; venue: 'Polymarket' | 'Kalshi'; href: string; fair?: number }
type AssetInfo = Record<Asset, { spot: number | null; vol: number | null; change24h: number }>;

const CATS: ['all' | 'crypto' | 'politics' | 'sports' | 'general', string][] = [['all', 'All'], ['crypto', 'Crypto'], ['politics', 'Politics'], ['sports', 'Sports'], ['general', 'Culture & tech']];
const NAME: Record<string, Asset> = { Bitcoin: 'BTC', Ethereum: 'ETH', Solana: 'SOL' };
const POLY_TOUCH = /^Will (Bitcoin|Ethereum|Solana) (dip to|reach) \$([\d,]+) by December 31, 2026\?$/;

export default function MarketsScreen() {
  const router = useRouter();
  const q = (useSearchParams().get('q') ?? '').trim().toLowerCase();
  const [poly, setPoly] = useState<PolyM[] | null>(null);
  const [kal, setKal] = useState<KalM[] | null>(null);
  const [edge, setEdge] = useState<{ markets: EdgeMarket[]; assets: AssetInfo } | null>(null);
  const [signals, setSignals] = useState<Signal[] | null>(null);
  const [cat, setCat] = useState<(typeof CATS)[number][0]>('all');
  const [venue, setVenue] = useState<'all' | 'Polymarket' | 'Kalshi'>('all');
  const [shown, setShown] = useState(20);

  useEffect(() => {
    fetch('/api/markets').then(r => r.json()).then(d => setPoly(d.markets ?? [])).catch(() => setPoly([]));
    fetch('/api/dflow').then(r => r.json()).then(d => setKal(d.markets ?? [])).catch(() => setKal([]));
    fetch('/api/edge').then(r => r.json()).then(d => d.markets && setEdge(d)).catch(() => {});
    fetch('/api/signals').then(r => r.json()).then(d => setSignals(d.signals ?? [])).catch(() => setSignals([]));
  }, []);

  const fairByTicker = useMemo(() => new Map((edge?.markets ?? []).map(m => [m.ticker, m.fair])), [edge]);
  const polyFair = (question: string) => {
    const r = question.match(POLY_TOUCH); if (!r || !edge) return undefined;
    const asset = NAME[r[1]], a = edge.assets[asset];
    const k = edge.markets.find(m => m.asset === asset && m.k === +r[3].replace(/,/g, '') && m.kind === (r[2] === 'dip to' ? 'touch-down' : 'touch-up'));
    return k && a.spot && a.vol ? fairValue(k, a.spot, a.vol) : undefined;
  };

  const all: Row[] = useMemo(() => {
    const p: Row[] = (poly ?? []).map(m => {
      const lead = m.outcomes && m.outcomes.length > 2 ? [...m.outcomes].sort((a, b) => b.probability - a.probability)[0] : null;
      return { id: m.id, q: m.question, sub: lead ? `Leading: ${lead.name}` : undefined, p: lead ? lead.probability : m.probability, v24: m.volume24h, cat: m.category, end: Date.parse(m.endDate) / 1000, img: m.image, venue: 'Polymarket', href: `/market/${m.id}`, fair: polyFair(m.question) };
    });
    const k: Row[] = (kal ?? []).filter(m => m.yesPct != null).map(m => ({ id: m.id, q: m.question, sub: m.event || undefined, p: (m.yesPct ?? 0) / 100, v24: m.volume24h, cat: m.category, end: m.closeTime, img: m.image, venue: 'Kalshi', href: `/kalshi/${m.id}`, fair: fairByTicker.get(m.id) }));
    return [...p, ...k].sort((a, b) => b.v24 - a.v24);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poly, kal, fairByTicker, edge]);

  const inScope = (r: Row, c = cat) => (c === 'all' || r.cat === c) && (venue === 'all' || r.venue === venue) && (!q || r.q.toLowerCase().includes(q));
  const list = all.filter(r => inScope(r));
  const counts = Object.fromEntries(CATS.map(([k]) => [k, all.filter(r => inScope(r, k)).length]));
  const loading = !poly || !kal;

  const edges = useMemo(() => [...(edge?.markets ?? [])].filter(m => m.edge > 0.01 && m.side).sort((a, b) => b.edge - a.edge).slice(0, 5), [edge]);
  const gap = signals?.find(s => s.kind === 'gap');
  const lead = list[0];
  const btc = edge?.assets.BTC;

  return (
    <AppShell active="Markets" crumb={<b>Markets</b>}>
      <TitleRow
        title={q ? `Markets matching “${q}”` : 'Markets'}
        finding={loading ? 'Loading every market from Polymarket and Kalshi…' : lead ? <><b>{lead.q}</b> leads with {usdK(lead.v24)} traded in 24h.{btc ? ` Bitcoin is ${btc.change24h >= 0 ? 'up' : 'down'} ${Math.abs(btc.change24h).toFixed(1)}% today` : ''}{edge ? <>; Edge flags <b>{edge.markets.filter(m => m.edge > 0.01).length} crypto markets</b> as mispriced.</> : '.'}</> : 'No markets match.'}
        right={q ? <Link className="btn" href="/markets">Clear search</Link> : undefined}
      />

      <div className="bar-row">
        <Tabs items={CATS} value={cat} onChange={c => { setCat(c); setShown(20); }} counts={loading ? undefined : counts} />
        <div style={{ padding: '6px 0', display: 'flex', alignItems: 'center', gap: 14 }}>
          <TextSel label="Venue" items={[['all', 'All venues'], ['Polymarket', 'Polymarket'], ['Kalshi', 'Kalshi']]} value={venue} onChange={v => { setVenue(v); setShown(20); }} />
          <span className="faint" title="World markets arrive once API access is approved">World · soon</span>
        </div>
      </div>

      <div className="row">
        <section className="card">
          <div className="card-h"><h2>Most traded, last 24h</h2><span className="meta">{loading ? '' : `${Math.min(shown, list.length)} of ${list.length}`}</span></div>
          {loading ? <Skeleton rows={10} /> : (
            <table style={{ marginTop: 8 }}>
              <thead><tr><th>Market</th><th className="hide-md">Venue</th><th className="r">Chance</th><th className="hide-sm hide-lg">Crada fair</th><th className="r">24h volume</th><th className="r hide-md">Closes</th></tr></thead>
              <tbody>
                {list.length === 0 && <tr><td colSpan={6} className="muted" style={{ height: 56 }}>No markets match. Try another category or search.</td></tr>}
                {list.slice(0, shown).map(r => (
                  <tr key={`${r.venue}-${r.id}`} className="link" onClick={() => router.push(r.href)}>
                    <td><div className="qcell">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {r.img ? <img src={r.img} alt="" loading="lazy" /> : <span className="ph" />}
                      <div style={{ minWidth: 0 }}><span className="q">{r.q}</span>{r.sub && <span className="sub">{r.sub}</span>}</div>
                    </div></td>
                    <td className="hide-md"><Venue name={r.venue} /></td>
                    <td className="r num" style={{ fontSize: 15, fontWeight: 500 }}>{pct(r.p)}</td>
                    <td className="hide-sm hide-lg">{r.fair != null ? <GapStrip market={r.p} fair={r.fair} width={120} /> : <span className="faint">—</span>}</td>
                    <td className="r num">{usdK(r.v24)}</td>
                    <td className="r num faint hide-md">{new Date(r.end * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!loading && shown < list.length && <div style={{ padding: 16 }}><button className="btn wide" onClick={() => setShown(s => s + 20)}>Show 20 more</button></div>}
        </section>

        <aside className="stack">
          <Card title="Widest edges" meta={<Link href="/edge">Open Edge →</Link>}>
            {!edge ? <Skeleton rows={4} /> : edges.length === 0 ? <p className="note">No crypto market looks mispriced right now.</p> : edges.map((m, i) => (
              <Link key={m.ticker} href={`/kalshi/${m.ticker}`} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 12px', padding: '10px 0', borderTop: i ? '1px solid var(--rule)' : 0 }}>
                <span style={{ fontWeight: 500 }}>{m.asset} {m.label.toLowerCase()}</span>
                <span className="num">+{(m.edge * 100).toFixed(1)} <span className={m.side === 'yes' ? 'pos' : 'neg'}>{m.side!.toUpperCase()}</span></span>
                <span style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }} className="note">
                  <GapStrip market={m.mid ?? m.yesAsk ?? 0} fair={m.fair} width={200} /><span className="num">{pct(m.mid ?? m.yesAsk ?? 0)} → {pct(m.fair)}</span>
                </span>
              </Link>
            ))}
          </Card>
          <Card title="Right now" meta={<Link href="/signals">All signals →</Link>}>
            {!signals ? <Skeleton rows={4} /> : (gap ? [gap, ...signals.filter(s => s !== gap)] : signals).slice(0, 5).map((s, i) => (
              <Link key={s.id} href={s.href} style={{ display: 'block', padding: '9px 0', borderTop: i ? '1px solid var(--rule)' : 0 }}>
                <span style={{ display: 'block', fontWeight: 500 }}>{s.title}</span>
                <span className="note">{s.detail}</span>
              </Link>
            ))}
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}
