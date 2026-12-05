'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import AppShell from '@/app/components/AppShell';
import { Card, GapStrip, Skeleton } from '@/app/components/terminal/ui';
import { PriceChart, type Pt } from '@/app/components/terminal/charts';
import { bestEdge, fairValue, hedgeFor, type Asset, type EdgeMarket } from '@/lib/edge';
import type { PerpStats } from '@/lib/phoenix';
import { pct, cents, usd, usdK, pts, daysUntil, shortDate } from '@/lib/format';

interface KalshiMarket {
  id: string; question: string; subtitle: string; status: string; result: string | null;
  yesBid: number | null; yesAsk: number | null; noBid: number | null; noAsk: number | null;
  volume: number; volume24h: number; openInterest: number; closeTime: number;
  rulesPrimary: string; eventTicker: string; image: string | null; tradeUrl: string;
}
interface Book { yes: [number, number][]; no: [number, number][]; trades: { t: string; side: string; yes: number; n: number }[] }
interface News { title: string; link: string; source: string; minsAgo: number; sentiment: string }
interface AssetInfo { spot: number | null; vol: number | null; perp: PerpStats | null }
interface Analysis { verdict: string; signals: string[]; assessment: string; risk: string; catalyst: string }
interface PolyMarket { q: string; p: number }

const ASSET_NAME: Record<Asset, string> = { BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana' };
const etDay = (t: number) => new Date((t - 6 * 3600) * 1000).toISOString().slice(0, 10);

export default function KalshiMarketPage() {
  const { id } = useParams<{ id: string }>();
  const [m, setM] = useState<KalshiMarket | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hist, setHist] = useState<(Pt & { v: number })[] | null>(null);
  const [book, setBook] = useState<Book | null>(null);
  const [news, setNews] = useState<News[] | null>(null);
  const [edge, setEdge] = useState<{ market: EdgeMarket; asset: AssetInfo } | null>(null);
  const [curve, setCurve] = useState<EdgeMarket[]>([]);
  const [poly, setPoly] = useState<PolyMarket[]>([]);
  const [under, setUnder] = useState<Pt[] | undefined>(undefined);
  const qs = useSearchParams().get('side');
  const [side, setSide] = useState<'yes' | 'no' | null>(qs === 'yes' || qs === 'no' ? qs : null);
  const [now] = useState(() => Date.now() / 1000);
  const [stake, setStake] = useState(100);
  const [ai, setAi] = useState<Analysis | 'loading' | 'error' | null>(null);

  useEffect(() => {
    fetch(`/api/kalshi/${id}`).then(r => r.json()).then(d => d.error ? setErr(d.error) : setM(d)).catch(() => setErr('Could not load this market.'));
    fetch(`/api/kalshi/${id}/history`).then(r => r.json()).then(d => setHist(d.history ?? [])).catch(() => setHist([]));
    fetch(`/api/kalshi/${id}/book`).then(r => r.json()).then(setBook).catch(() => setBook({ yes: [], no: [], trades: [] }));
    fetch(`/api/kalshi/${id}/news`).then(r => r.json()).then(d => setNews(d.news ?? [])).catch(() => setNews([]));
    fetch('/api/edge').then(r => r.json()).then(d => {
      const one: EdgeMarket | undefined = d.markets?.find((x: EdgeMarket) => x.ticker === id);
      if (!one) return;
      setEdge({ market: one, asset: d.assets[one.asset] });
      setCurve(d.markets.filter((x: EdgeMarket) => x.series === one.series));
      fetch(`/api/spot-history?asset=${one.asset}`).then(r => r.json()).then(h => setUnder(h.history)).catch(() => {});
      fetch('/api/markets').then(r => r.json()).then(pm => setPoly((pm.markets ?? []).map((x: { question: string; probability: number }) => ({ q: x.question, p: x.probability })))).catch(() => {});
    }).catch(() => {});
  }, [id]);

  // one price snapshot for the page: the live order book when we have it
  const bestYesBid = book?.yes.at(-1)?.[0] ?? m?.yesBid ?? null;
  const bestNoBid = book?.no.at(-1)?.[0] ?? m?.noBid ?? null;
  const yesAsk = bestNoBid != null ? +(1 - bestNoBid).toFixed(2) : m?.yesAsk ?? null;
  const noAsk = bestYesBid != null ? +(1 - bestYesBid).toFixed(2) : m?.noAsk ?? null;
  const mid = bestYesBid != null && yesAsk != null ? (bestYesBid + yesAsk) / 2 : yesAsk;

  const em = edge?.market, A = edge?.asset;
  const fair = em && A?.spot && A.vol ? fairValue(em, A.spot, A.vol) : null;
  const be = fair != null ? bestEdge(fair, yesAsk, noAsk) : null;
  const pick = side ?? be?.side ?? 'no';

  const H = useMemo(() => (hist ?? []).map(x => ({ ...x, day: etDay(x.t) })), [hist]);
  const moves = useMemo(() => H.map((p, i) => i ? { ...p, from: H[i - 1].p, d: p.p - H[i - 1].p } : null)
    .filter((x): x is NonNullable<typeof x> => !!x && Math.abs(x.d) >= 0.08).slice(-3), [H]);
  const underAt = (t: number) => under?.length ? under.reduce((a, x) => Math.abs(x.t - t) < Math.abs(a.t - t) ? x : a).p : null;
  const underMove = (t: number) => { const end = Math.min(t, now); const a = underAt(end - 86400), b = underAt(end); return a && b ? b / a - 1 : null; };

  const last = H.at(-1), prev = H.at(-2);
  const lastMove = last && prev ? last.p - prev.p : 0;
  const um = last ? underMove(last.t) : null;
  const assetName = em ? ASSET_NAME[em.asset] : null;

  const finding = !m ? null : last && prev && Math.abs(lastMove) >= 0.05
    ? <>{lastMove > 0 ? 'Jumped' : 'Fell'} from <b>{cents(prev.p)} to {cents(last.p)} on {shortDate(last.t - 6 * 3600)}</b>{um != null && assetName ? ` as ${assetName} ${um < 0 ? 'fell' : 'rose'} ${Math.abs(um * 100).toFixed(1)}%` : ''}.{fair != null ? <> Crada&apos;s fair value is <b>{pct(fair)}</b>.</> : null}</>
    : <>Trading at <b>{mid != null ? pct(mid, 1) : '—'}</b> with {Math.round(m.volume24h).toLocaleString()} contracts traded in 24h.{fair != null ? <> Crada&apos;s fair value is <b>{pct(fair)}</b>.</> : null}</>;

  // the whole curve: siblings in the same series, with Polymarket's matching question where one exists
  const polyFor = (x: EdgeMarket) => {
    if (!x.k || x.kind === 'terminal') return null;
    const name = ASSET_NAME[x.asset], verb = x.kind === 'touch-down' ? 'dip to' : 'reach';
    const q = `Will ${name} ${verb} $${x.k.toLocaleString('en-US')} by December 31, 2026?`;
    return poly.find(p => p.q === q)?.p ?? null;
  };

  const mkLink = (href: string, label: string) => <a className="btn primary wide" href={href} target="_blank" rel="noreferrer">{label}</a>;
  const crumb = <><Link href="/markets">Markets</Link> <span className="faint">/</span> <b>{em ? `${em.asset} ${em.label.toLowerCase()}` : (m?.question ?? id)}</b></>;

  if (err) return <AppShell active="Markets" crumb={crumb}><p className="card empty">{err} <Link className="btn" href="/markets">Back to markets</Link></p></AppShell>;

  return (
    <AppShell active="Markets" crumb={crumb}>
      <div className="title-row">
        <div>
          <h1 className="t-title">{m?.question ?? 'Loading…'}</h1>
          {m?.subtitle && <p className="muted" style={{ marginTop: 2 }}>{m.subtitle}</p>}
          <p className="finding">{finding}</p>
        </div>
        <div className="stamp hide-sm">
          <span>Kalshi{em ? ' · CoinGecko' : ''}</span>
          <button className="btn" onClick={() => navigator.share?.({ title: m?.question, url: location.href }).catch(() => {}) ?? navigator.clipboard.writeText(location.href)}>Share</button>
        </div>
      </div>

      <section className="card kpis" style={{ marginTop: 20, ['--n' as string]: em ? 5 : 4 }} aria-label="Prices">
        <div><div className="l">Chance (Kalshi)</div><div className="v">{mid != null ? pct(mid, 1) : '—'}</div><div className="d">{bestYesBid != null ? cents(bestYesBid) : '—'} bid · {yesAsk != null ? cents(yesAsk) : '—'} ask</div></div>
        {em && <div><div className="l">Crada fair</div><div className="v ink-accent">{fair != null ? pct(fair, 1) : '—'}</div><div className="d">at {A?.vol ? (A.vol * 100).toFixed(1) : '—'}% realised vol</div></div>}
        <div><div className="l">Volume, 24h</div><div className="v">{m ? Math.round(m.volume24h).toLocaleString() : '—'}</div><div className="d">contracts</div></div>
        <div><div className="l">Open interest</div><div className="v">{m ? Math.round(m.openInterest).toLocaleString() : '—'}</div><div className="d">contracts</div></div>
        <div><div className="l">Closes</div><div className="v">{m ? shortDate(m.closeTime) : '—'}</div><div className="d">{m ? `${daysUntil(m.closeTime)} days left` : ''}</div></div>
      </section>

      <div className="row">
        <section className="card">
          <div className="card-h"><h2>Price, and what moved it</h2>
            <span className="meta"><span style={{ display: 'inline-block', width: 10, height: 2, background: '#7c3aed', verticalAlign: 3, marginRight: 6 }} />Chance{em && <> &nbsp; <span style={{ display: 'inline-block', width: 10, height: 2, background: '#8d8f95', verticalAlign: 3, marginRight: 6 }} />{assetName} price</>}</span></div>
          <div className="card-b">
            {hist ? <PriceChart series={H} under={under} underLabel={`${assetName} price`} fair={fair} marks={moves.map(x => ({ t: x.t, label: '' }))} /> : <Skeleton rows={6} />}
            {moves.length > 0 && <div style={{ marginTop: 14 }}>
              <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Days that moved it</div>
              {moves.map((x, i) => {
                const um2 = underMove(x.t);
                return <div key={x.t} style={{ display: 'grid', gridTemplateColumns: '28px 1fr auto', gap: 12, alignItems: 'center', padding: '9px 0', borderTop: '1px solid var(--rule)' }}>
                  <span className="num" style={{ width: 20, height: 20, borderRadius: '50%', border: '1px solid var(--accent-ink)', color: 'var(--accent-ink)', fontSize: 11, lineHeight: '18px', textAlign: 'center' }}>{i + 1}</span>
                  <span>{shortDate(x.t - 6 * 3600)} · chance {x.d > 0 ? 'jumped' : 'fell'} from {cents(x.from)} to {cents(x.p)}</span>
                  <span className="num" style={{ textAlign: 'right' }}>{x.d > 0 ? '+' : '−'}{Math.abs(x.d * 100).toFixed(0)} pts<br /><span className="muted" style={{ fontSize: 12 }}>{um2 != null && em ? `${em.asset} ${um2 >= 0 ? '+' : '−'}${Math.abs(um2 * 100).toFixed(1)}%` : ''}</span></span>
                </div>;
              })}
            </div>}
            <p className="note" style={{ marginTop: 10 }}>Daily close on Kalshi{em ? `; ${assetName} price by CoinGecko API` : ''}.</p>
          </div>
        </section>

        <section className="card">
          <div className="card-h"><h2>Order book</h2><span className="meta">Kalshi · YES side</span></div>
          <div className="card-b">
            {!book ? <Skeleton rows={6} /> : (() => {
              const bids = [...book.yes].reverse().slice(0, 6), asks = [...book.no].reverse().slice(0, 6).map(([p, q]) => [+(1 - p).toFixed(2), q] as [number, number]);
              const qmax = Math.max(1, ...bids.map(x => x[1]), ...asks.map(x => x[1]));
              const lvl = ([p, q]: [number, number], color: string, right: boolean) => (
                <div key={p} style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', padding: '3px 6px' }} className="num">
                  <i style={{ position: 'absolute', top: 1, bottom: 1, [right ? 'right' : 'left']: 0, width: `${(q / qmax * 100).toFixed(0)}%`, background: color, opacity: 0.22 }} />
                  <span style={{ position: 'relative' }}>{cents(p)}</span><span style={{ position: 'relative' }}>{Math.round(q).toLocaleString()}</span>
                </div>
              );
              return <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 12 }}>
                  <div><div className="faint" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span>Bids</span><span>Contracts</span></div>{bids.map(b => lvl(b, 'var(--pos)', true))}</div>
                  <div><div className="faint" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span>Asks</span><span>Contracts</span></div>{asks.map(a => lvl(a, 'var(--neg)', false))}</div>
                </div>
                {yesAsk != null && bestYesBid != null && <p className="note" style={{ textAlign: 'center', marginTop: 8 }}>Spread {Math.round((yesAsk - bestYesBid) * 100)}¢ · mid {mid != null ? pct(mid, 1) : '—'}</p>}
                <div className="muted" style={{ fontSize: 12, margin: '14px 0 4px' }}>Last trades, UTC</div>
                {book.trades.length === 0 && <p className="note">No recent trades.</p>}
                {book.trades.slice(0, 8).map((x, i) => (
                  <div key={i} className="num" style={{ display: 'grid', gridTemplateColumns: '52px 1fr auto auto', gap: 12, fontSize: 12, lineHeight: '24px' }}>
                    <span className="faint">{x.t.slice(11, 16)}</span><span className={x.side === 'yes' ? 'pos' : 'neg'}>Bought {x.side.toUpperCase()}</span>
                    <span>{cents(x.side === 'yes' ? x.yes : 1 - x.yes)}</span><span className="muted" style={{ textAlign: 'right' }}>{Math.round(x.n).toLocaleString()}</span>
                  </div>
                ))}
              </>;
            })()}
          </div>
        </section>
      </div>

      <div className="row">
        <section className="card">
          <div className="card-h"><h2>News on this market</h2><span className="meta">Move in chance since each story</span></div>
          <div className="card-b">
            {!news ? <Skeleton rows={4} /> : news.length === 0 ? <p className="note">No recent news found for this market.</p> : news.map((n, i) => {
              const pubDay = etDay(now - n.minsAgo * 60 + 6 * 3600);
              const ref = [...H].reverse().find(x => x.day < pubDay) ?? H[0];
              const d = ref && mid != null ? mid - ref.p : null;
              const ago = n.minsAgo < 120 ? `${n.minsAgo}m ago` : n.minsAgo < 2880 ? `${Math.round(n.minsAgo / 60)}h ago` : `${Math.round(n.minsAgo / 1440)}d ago`;
              return (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 16px', padding: '11px 0', borderTop: i ? '1px solid var(--rule)' : 0 }}>
                  <a href={n.link} target="_blank" rel="noreferrer">{n.title.replace(/ - [^-]+$/, '')}</a>
                  <span className={`num ${d == null || Math.abs(d) < 0.01 ? 'faint' : ''}`}>{d == null ? '—' : Math.abs(d) < 0.01 ? 'flat' : `${d > 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(0)} pts`}</span>
                  <span className="note"><bdi>{n.source}</bdi> · {ago}</span>
                </div>
              );
            })}
          </div>
        </section>

        {em && A?.spot && A.vol && fair != null && yesAsk != null && noAsk != null ? (
          <Card title="Crada Edge" meta={<Link href="/edge">All edges →</Link>}>
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
                <div><div className="muted" style={{ fontSize: 12 }}>Market</div><div className="num" style={{ fontSize: 22 }}>{pct(mid ?? yesAsk, 1)}</div></div>
                <div><div className="muted" style={{ fontSize: 12 }}>Fair value</div><div className="num ink-accent" style={{ fontSize: 22 }}>{pct(fair, 1)}</div></div>
                <div><div className="muted" style={{ fontSize: 12 }}>Edge</div><div className={`num ${be && be.edge > 0.01 ? (be.side === 'no' ? 'neg' : 'pos') : 'faint'}`} style={{ fontSize: 22 }}>{be ? pts(be.edge) : '—'}</div></div>
              </div>
              <GapStrip market={mid ?? yesAsk} fair={fair} width="100%" />
              <div className="sidepick" role="group" aria-label="Side">
                <button aria-pressed={pick === 'yes'} onClick={() => setSide('yes')}>Buy YES <span className="num">{cents(yesAsk)}</span></button>
                <button aria-pressed={pick === 'no'} onClick={() => setSide('no')}>Buy NO <span className="num">{cents(noAsk)}</span></button>
              </div>
              {(() => {
                const ask = pick === 'yes' ? yesAsk : noAsk, n = stake / ask, worth = n * (pick === 'yes' ? fair : 1 - fair);
                const h = hedgeFor({ ...em, yesAsk, noAsk }, pick, stake, A.spot!, A.vol!);
                return <p style={{ lineHeight: '20px' }}>{usd(stake)} buys {n.toFixed(1)} {pick.toUpperCase()}, worth <span className="ink-accent num">{usd(worth, 2)}</span> at fair value.{h && A.perp ? <> To bet only on the mispricing, <b className={h.direction === 'short' ? 'neg' : 'pos'}>{h.direction} {h.units.toFixed(em.asset === 'BTC' ? 4 : 3)} {em.asset}-PERP</b> on Phoenix <span className="muted">(≈{usd(h.notional)})</span>.</> : null}</p>;
              })()}
              <div className="seg" role="group" aria-label="Stake">{[10, 100, 1000].map(s => <button key={s} aria-pressed={stake === s} onClick={() => setStake(s)}>${s.toLocaleString()}</button>)}</div>
              {m && mkLink(m.tradeUrl, `Buy ${pick.toUpperCase()} at ${cents(pick === 'yes' ? yesAsk : noAsk)}`)}
              {A.perp && <a className="btn wide" href={A.perp.url} target="_blank" rel="noreferrer">Open {em.asset}-PERP on Phoenix</a>}
              <p className="note">Model: {em.asset} {usd(A.spot, A.spot < 100 ? 2 : 0)}, {(A.vol * 100).toFixed(1)}% realised volatility, {daysUntil(em.closeTime)} days left. Not advice. Phoenix is unavailable in the US and UK.</p>
            </div>
          </Card>
        ) : (
          <Card title="Trade this market" meta="Executes on the venue">
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="sidepick" role="group" aria-label="Side">
                <button aria-pressed={pick === 'yes'} onClick={() => setSide('yes')}>Buy YES <span className="num">{yesAsk != null ? cents(yesAsk) : '—'}</span></button>
                <button aria-pressed={pick === 'no'} onClick={() => setSide('no')}>Buy NO <span className="num">{noAsk != null ? cents(noAsk) : '—'}</span></button>
              </div>
              {m && mkLink(m.tradeUrl, `Buy ${pick.toUpperCase()} on Kalshi`)}
              <button className="btn wide" onClick={() => {
                setAi('loading');
                fetch(`/api/kalshi/${id}/analyze`).then(r => r.json()).then(d => setAi(d.analysis ?? 'error')).catch(() => setAi('error'));
              }}>Explain this market</button>
              {ai === 'loading' && <p className="note">Reading the market…</p>}
              {ai === 'error' && <p className="note">Couldn&apos;t load an explanation right now.</p>}
              {ai && typeof ai === 'object' && <div><p>{ai.assessment}</p><p className="note" style={{ marginTop: 8 }}>What could move it: {ai.catalyst}</p><p className="note" style={{ marginTop: 4 }}>AI summary. Not advice.</p></div>}
            </div>
          </Card>
        )}
      </div>

      {em && curve.length > 1 && <>
        <h2 className="section-title">The whole curve</h2>
        <div className="row">
          <section className="card">
            <table style={{ marginTop: 4 }}>
              <thead><tr><th>{em.kind === 'terminal' ? `${em.asset} on ${shortDate(em.closeTime)}` : `${assetName} ${em.kind === 'touch-down' ? 'dips' : 'hits'} …`}</th><th className="r">Kalshi</th><th className="r">Polymarket</th><th className="hide-sm">Market vs fair</th><th className="r">Crada fair</th><th className="r">Venue gap</th></tr></thead>
              <tbody>
                {[...curve].sort((x, y) => (y.k ?? y.lo ?? 0) - (x.k ?? x.lo ?? 0)).map(x => {
                  const kp = x.ticker === id && mid != null ? mid : (x.mid ?? x.yesAsk ?? 0), pp = polyFor(x), f = A?.spot && A.vol ? fairValue(x, A.spot, A.vol) : x.fair;
                  const g = pp != null ? kp - pp : null;
                  return (
                    <tr key={x.ticker} className="link" aria-selected={x.ticker === id} onClick={() => { location.href = `/kalshi/${x.ticker}`; }}>
                      <td>{x.label}</td><td className="r num">{pct(kp, 1)}</td><td className="r num">{pp != null ? pct(pp, 1) : <span className="faint">—</span>}</td>
                      <td className="hide-sm"><GapStrip market={kp} fair={f} /></td><td className="r num ink-accent">{pct(f, 1)}</td>
                      <td className="r num">{g == null ? <span className="faint">—</span> : `${g >= 0 ? '+' : '−'}${Math.abs(g * 100).toFixed(1)}`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
          <Card title="How it resolves" meta="Read the full rules">
            <p className="muted">{m?.rulesPrimary}</p>
            <p className="muted" style={{ marginTop: 10 }}>Polymarket lists similar questions with its own price source and cut-off. Check both before trading a gap between venues.</p>
          </Card>
        </div>
      </>}

      {!em && m && <Card title="How it resolves" style={{ marginTop: 24 }}><p className="muted">{m.rulesPrimary}</p></Card>}
      {em && A?.perp && <p className="note" style={{ marginTop: 16 }}>Perp data by Phoenix · {em.asset}-PERP {usd(A.perp.mark, A.perp.mark < 100 ? 2 : 0)} · funding {A.perp.fundingAnnualized >= 0 ? '+' : '−'}{Math.abs(A.perp.fundingAnnualized * 100).toFixed(1)}%/yr · 24h volume {usdK(A.perp.dayVolumeUsd)}</p>}
    </AppShell>
  );
}
