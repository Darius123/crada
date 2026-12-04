'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/app/components/AppShell';
import { GapStrip, TitleRow, Tabs, Skeleton } from '@/app/components/terminal/ui';
import { bestEdge, fairValue, hedgeFor, type Asset, type EdgeMarket } from '@/lib/edge';
import type { PerpStats } from '@/lib/phoenix';
import { pct, cents, usd, usdK, pts, daysUntil } from '@/lib/format';

type AssetInfo = Record<Asset, { spot: number | null; change24h: number; vol: number | null; perp: PerpStats | null }>;
type Priced = EdgeMarket & { f: number };
const KIND = { terminal: 'Price at expiry', 'touch-up': 'Touch ↑', 'touch-down': 'Touch ↓' } as const;

/** The crowd's year-end distribution (Kalshi buckets) against Crada's fair distribution. */
function Distribution({ buckets, spot }: { buckets: Priced[]; spot: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(800);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect();
  }, []);
  let b = buckets.filter(x => x.lo != null && x.hi != null).sort((x, y) => x.lo! - y.lo!);
  const mass = (x: Priced) => Math.max(x.mid ?? 0, x.f);
  while (b.length > 3 && mass(b[0]) < 0.008) b = b.slice(1);
  while (b.length > 3 && mass(b[b.length - 1]) < 0.008) b = b.slice(0, -1);
  const H = 300, L = 40, R = 12, T = 22, B = 26;
  if (!b.length) return <div ref={ref}><p className="muted" style={{ padding: '40px 0' }}>No price-at-expiry ladder for this asset.</p></div>;
  const lo = b[0].lo!, hi = b[b.length - 1].hi!;
  const ymaxRaw = Math.max(...b.map(mass)), step = ymaxRaw > 0.3 ? 0.1 : 0.05, ymax = Math.ceil((ymaxRaw + 0.001) / step) * step;
  const X = (v: number) => L + (v - lo) / (hi - lo) * (W - L - R), Y = (v: number) => T + (1 - v / ymax) * (H - T - B);
  const raw = (hi - lo) / 7, mag = Math.pow(10, Math.floor(Math.log10(raw))), lstep = [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => k >= raw)!;
  const ticks: number[] = []; for (let v = Math.ceil(lo / lstep) * lstep; v <= hi; v += lstep) ticks.push(v);
  const yt: number[] = []; for (let v = 0; v <= ymax + 1e-9; v += step) yt.push(v);
  const path = b.map((x, i) => `${i ? 'L' : 'M'}${X(x.lo!)},${Y(x.f)}L${X(x.hi!)},${Y(x.f)}`).join('');
  return (
    <div ref={ref}>
      <svg className="chart" width={W} height={H} role="img" aria-label="Kalshi year-end price buckets against Crada fair value">
        {yt.map(v => <g key={v}><line className="grid" x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} /><text x={L - 8} y={Y(v) + 4} textAnchor="end">{Math.round(v * 100)}%</text></g>)}
        {b.map(x => <rect key={x.ticker} x={X(x.lo!) + 1} y={Y(x.mid ?? 0)} width={Math.max(1, X(x.hi!) - X(x.lo!) - 2)} height={Y(0) - Y(x.mid ?? 0)} fill="#4a4a52" />)}
        <path d={path} fill="none" stroke="#7c3aed" strokeWidth={2} />
        {ticks.map(v => <text key={v} x={X(v)} y={H - 6} textAnchor="middle">{v >= 1000 ? `$${v / 1000}K` : `$${v}`}</text>)}
        {spot > lo && spot < hi && <g><line x1={X(spot)} x2={X(spot)} y1={T - 8} y2={Y(0)} stroke="#f5f5f6" /><text x={X(spot) + 6} y={T - 10} style={{ fill: '#f5f5f6' }}>Spot {usd(spot, spot < 100 ? 2 : 0)}</text></g>}
      </svg>
    </div>
  );
}

export default function EdgePage() {
  const router = useRouter();
  const [assets, setAssets] = useState<AssetInfo | null>(null);
  const [markets, setMarkets] = useState<EdgeMarket[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asset, setAsset] = useState<Asset>('BTC');
  const [only, setOnly] = useState(true);
  const [mult, setMult] = useState(1);

  const load = () => fetch('/api/edge').then(r => r.json()).then(d => {
    if (d.error) { setError(d.error); return; }
    setAssets(d.assets); setMarkets(d.markets); setUpdatedAt(d.updatedAt); setError(null);
  }).catch(() => setError('Could not reach the Edge engine.'));
  useEffect(() => { load(); const id = setInterval(load, 30_000); return () => clearInterval(id); }, []);

  const priced: Priced[] = useMemo(() => !assets ? [] : markets.map(m => {
    const a = assets[m.asset];
    if (!a.spot || !a.vol) return { ...m, f: m.fair };
    const f = fairValue(m, a.spot, a.vol * mult);
    return { ...m, f, fair: f, ...bestEdge(f, m.yesAsk, m.noAsk) };
  }), [markets, assets, mult]);

  const mis = priced.filter(m => m.edge > 0.01);
  const top = [...mis].sort((x, y) => y.edge - x.edge)[0];
  const mine = priced.filter(m => m.asset === asset);
  const rows = mine.filter(m => !only || m.edge > 0.01).sort((x, y) => y.edge - x.edge);
  const a = assets?.[asset], vol = (a?.vol ?? 0) * mult;
  const dp = asset === 'BTC' ? 4 : asset === 'ETH' ? 3 : 2;
  const buckets = mine.filter(m => m.kind === 'terminal');
  const low = a?.spot ? buckets.filter(x => x.hi != null && x.hi <= a.spot! * 0.9) : [];
  const crowdLow = low.reduce((s, x) => s + (x.mid ?? 0), 0), fairLow = low.reduce((s, x) => s + x.f, 0);
  const count = (k: Asset) => priced.filter(m => m.asset === k && m.edge > 0.01).length;

  return (
    <AppShell active="Edge" crumb={<b>Edge</b>}>
      <TitleRow
        title="Edge"
        finding={top ? <><b>{mis.length} of {priced.length} crypto markets</b> look mispriced at {mult.toFixed(2)}× realised volatility. Widest: <b>{top.asset} {top.label.toLowerCase()}</b> trades at {pct(top.mid ?? top.yesAsk ?? 0)} against a fair {pct(top.f)}.</> : assets ? `No market looks mispriced at ${mult.toFixed(2)}× realised volatility.` : 'Pricing every BTC, ETH and SOL market…'}
        right={<><span>{updatedAt ? `Updated ${new Date(updatedAt).toLocaleTimeString()}` : ''} · Data by CoinGecko API · Perps by Phoenix</span><button className="btn" onClick={load}>Refresh</button></>}
      />

      <div className="bar-row">
        <Tabs<Asset> items={[['BTC', 'BTC'], ['ETH', 'ETH'], ['SOL', 'SOL']]} value={asset} onChange={setAsset} counts={{ BTC: count('BTC'), ETH: count('ETH'), SOL: count('SOL') }} />
        <div style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap', padding: '6px 0' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--muted)', flexWrap: 'wrap' }}>
            How wild will crypto get?
            <input type="range" min={0.5} max={2} step={0.05} value={mult} onChange={e => setMult(+e.target.value)} style={{ width: 180, maxWidth: '100%' }} aria-label="Volatility, as a multiple of the last 90 days" />
            <span className="num" style={{ color: 'var(--text)', minWidth: 110 }}>{mult.toFixed(2)}× · {Math.round(vol * 100)}% vol</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--muted)', cursor: 'pointer' }}>
            <input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} style={{ accentColor: '#7c3aed' }} /> Only mispriced
          </label>
        </div>
      </div>

      {error && <p className="card empty" style={{ marginTop: 24 }}>{error} <button className="btn" onClick={load}>Retry</button></p>}

      <div className="row">
        <section className="card">
          <div className="card-h"><h2>Where {asset} ends 2026: the crowd against Crada</h2>
            <span className="meta"><span style={{ display: 'inline-block', width: 10, height: 10, background: '#4a4a52', marginRight: 6, verticalAlign: -1 }} />Kalshi order book &nbsp; <span style={{ display: 'inline-block', width: 10, height: 2, background: '#7c3aed', marginRight: 6, verticalAlign: 3 }} />Crada fair value</span></div>
          <div className="card-b">
            {assets && a?.spot ? <Distribution buckets={buckets} spot={a.spot} /> : <Skeleton rows={6} />}
            {low.length > 0 && <p className="note" style={{ marginTop: 6 }}>Below {usd(Math.round(a!.spot! * 0.9 / 1000) * 1000)}: the crowd puts {pct(crowdLow)} on it, Crada {pct(fairLow)} at your volatility view.</p>}
          </div>
        </section>
        <section className="card">
          <div className="card-h"><h2>{asset}</h2><span className="meta">What fair value is built from</span></div>
          <div className="card-b">
            {a ? <>
              <dl className="kv">
                <dt>Price (CoinGecko)</dt><dd className="num">{a.spot ? usd(a.spot, a.spot < 100 ? 2 : 0) : '—'}</dd>
                <dt>24h</dt><dd className={`num ${a.change24h < 0 ? 'neg' : ''}`}>{a.change24h >= 0 ? '+' : '−'}{Math.abs(a.change24h).toFixed(2)}%</dd>
                <dt>Realised volatility, 90 days</dt><dd className="num">{a.vol ? (a.vol * 100).toFixed(1) + '%' : '—'}</dd>
                <dt>Your view</dt><dd className="num ink-accent">{(vol * 100).toFixed(1)}%</dd>
                <dt>Phoenix {asset}-PERP</dt><dd className="num">{a.perp ? usd(a.perp.mark, a.perp.mark < 100 ? 2 : 0) : '—'}</dd>
                <dt>Funding, per year</dt><dd className="num">{a.perp ? `${a.perp.fundingAnnualized >= 0 ? '+' : '−'}${Math.abs(a.perp.fundingAnnualized * 100).toFixed(1)}%` : '—'}</dd>
                <dt>Perp volume, 24h</dt><dd className="num">{a.perp ? usdK(a.perp.dayVolumeUsd) : '—'}</dd>
              </dl>
              {a.perp && <p className="note" style={{ marginTop: 12 }}>{a.perp.fundingAnnualized >= 0 ? `Longs pay shorts ${(a.perp.fundingAnnualized * 100).toFixed(1)}% a year, so a short hedge earns funding while you hold it.` : `Shorts pay longs ${Math.abs(a.perp.fundingAnnualized * 100).toFixed(1)}% a year.`}</p>}
            </> : <Skeleton rows={7} />}
          </div>
        </section>
      </div>

      <h2 className="section-title">{rows.length} {only ? 'mispriced ' : ''}{asset} markets</h2>
      <section className="card" style={{ marginTop: 12 }}>
        <table>
          <thead><tr><th>Market</th><th className="hide-md">Type</th><th className="r">Market</th><th className="hide-sm">Market vs fair</th><th className="r">Fair</th><th className="r hide-sm">Edge</th><th>Take</th><th className="r hide-md">Hedge per $100</th><th className="r hide-md">Closes</th></tr></thead>
          <tbody>
            {!assets && <tr><td colSpan={9}><Skeleton rows={4} /></td></tr>}
            {assets && rows.length === 0 && <tr><td colSpan={9} className="muted" style={{ height: 56 }}>No {asset} market looks mispriced at this view. Move the slider to test another.</td></tr>}
            {rows.map(m => {
              const mk = m.mid ?? m.yesAsk ?? 0, h = m.side && a?.spot ? hedgeFor(m, m.side, 100, a.spot, vol) : null;
              return (
                <tr key={m.ticker} className="link" onClick={() => router.push(`/kalshi/${m.ticker}${m.side ? `?side=${m.side}` : ''}`)}>
                  <td><div className="qcell"><div><span className="q">{m.label}</span><span className="sub">{m.title}</span></div></div></td>
                  <td className="hide-md muted">{KIND[m.kind]}</td>
                  <td className="r num">{pct(mk)}</td>
                  <td className="hide-sm"><GapStrip market={mk} fair={m.f} /></td>
                  <td className="r num ink-accent">{pct(m.f)}</td>
                  <td className="r num hide-sm">{m.edge > 0.01 ? pts(m.edge) : <span className="faint">—</span>}</td>
                  <td>{m.edge > 0.01 && m.side ? <><span className={`side-${m.side}`}>Buy {m.side.toUpperCase()}</span> <span className="faint num">{cents((m.side === 'yes' ? m.yesAsk : m.noAsk) ?? 0)}</span></> : <span className="faint">Fair</span>}</td>
                  <td className="r num hide-md">{h && m.edge > 0.01 && h.notional >= 1 ? <>{h.direction === 'short' ? 'Short' : 'Long'} {usd(h.notional)} <span className="faint">{h.units.toFixed(dp)} {asset}</span></> : <span className="faint">—</span>}</td>
                  <td className="r num hide-md faint">{daysUntil(m.closeTime)}d</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <p className="note" style={{ marginTop: 16 }}>Fair value: a standard option-pricing model on the live price and 90 days of realised volatility. Crypto has fatter tails than the model assumes. A model, not advice.</p>
    </AppShell>
  );
}
