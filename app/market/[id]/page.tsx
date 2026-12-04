'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import AppShell from '@/app/components/AppShell';
import { Card, GapStrip, Skeleton } from '@/app/components/terminal/ui';
import { PriceChart, type Pt } from '@/app/components/terminal/charts';
import JupiterTrade from '@/app/components/terminal/JupiterTrade';
import { bestEdge, fairValue, hedgeFor, type Asset, type EdgeMarket } from '@/lib/edge';
import type { PerpStats } from '@/lib/phoenix';
import { pct, cents, usd, usdK, pts, daysUntil, shortDate, ago } from '@/lib/format';

interface PolyMarket {
  id: string; question: string; probability: number; volume: number; liquidity: number; category: string;
  endDate: string; description: string; tradeUrl: string; outcomes?: { name: string; probability: number }[];
}
interface Book { bids: [number, number][]; asks: [number, number][]; trades: { t: number; side: string; outcome: string; price: number; usd: number }[]; outcome: string | null }
interface News { title: string; link: string; source: string; minsAgo: number }
interface AssetInfo { spot: number | null; vol: number | null; perp: PerpStats | null }
interface Analysis { assessment: string; catalyst: string }

const POLY_TOUCH = /^Will (Bitcoin|Ethereum|Solana) (dip to|reach) \$([\d,]+) by December 31, 2026\?$/;
const ASSET: Record<string, Asset> = { Bitcoin: 'BTC', Ethereum: 'ETH', Solana: 'SOL' };

export default function PolymarketPage() {
  const { id } = useParams<{ id: string }>();
  const [m, setM] = useState<PolyMarket | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hist, setHist] = useState<Pt[] | null>(null);
  const [book, setBook] = useState<Book | null>(null);
  const [news, setNews] = useState<News[] | null>(null);
  const [edge, setEdge] = useState<{ market: EdgeMarket; asset: AssetInfo } | null>(null);
  const [under, setUnder] = useState<Pt[] | undefined>(undefined);
  const [side, setSide] = useState<'yes' | 'no' | null>(null);
  const [stake, setStake] = useState(100);
  const [ai, setAi] = useState<Analysis | 'loading' | 'error' | null>(null);
  const [now] = useState(() => Date.now() / 1000);

  useEffect(() => {
    fetch(`/api/market/${id}`).then(r => r.json()).then(d => d.market ? setM(d.market) : setErr('This market could not be found.')).catch(() => setErr('Could not load this market.'));
    fetch(`/api/market/${id}/history`).then(r => r.json()).then(d => setHist(d.history ?? [])).catch(() => setHist([]));
    fetch(`/api/market/${id}/book`).then(r => r.json()).then(setBook).catch(() => setBook({ bids: [], asks: [], trades: [], outcome: null }));
    fetch(`/api/market/${id}/news`).then(r => r.json()).then(d => setNews(d.news ?? [])).catch(() => setNews([]));
  }, [id]);

  // crypto touch questions map to Crada Edge (the matching Kalshi contract supplies strike and close)
  const touch = m?.question.match(POLY_TOUCH);
  useEffect(() => {
    if (!touch) return;
    const asset = ASSET[touch[1]], kind = touch[2] === 'dip to' ? 'touch-down' : 'touch-up', k = +touch[3].replace(/,/g, '');
    fetch('/api/edge').then(r => r.json()).then(d => {
      const km: EdgeMarket | undefined = d.markets?.find((x: EdgeMarket) => x.asset === asset && x.kind === kind && x.k === k);
      if (km) setEdge({ market: km, asset: d.assets[asset] });
    }).catch(() => {});
    fetch(`/api/spot-history?asset=${asset}`).then(r => r.json()).then(h => setUnder(h.history)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [touch?.[0]]);

  const bestBid = book?.bids[0]?.[0] ?? null, bestAsk = book?.asks[0]?.[0] ?? null;
  const multi = (m?.outcomes?.length ?? 0) > 2;
  const mid = bestBid != null && bestAsk != null ? (bestBid + bestAsk) / 2 : m?.probability ?? null;
  const yesAsk = bestAsk, noAsk = bestBid != null ? +(1 - bestBid).toFixed(3) : null;

  const em = edge?.market, A = edge?.asset;
  const fair = em && A?.spot && A.vol ? fairValue(em, A.spot, A.vol) : null;
  const be = fair != null ? bestEdge(fair, yesAsk, noAsk) : null;
  const pick = side ?? be?.side ?? 'yes';

  // days that moved it: a jump of 8+ points between consecutive points
  const moves = useMemo(() => (hist ?? []).map((p, i, a) => i ? { ...p, from: a[i - 1].p, d: p.p - a[i - 1].p } : null)
    .filter((x): x is NonNullable<typeof x> => !!x && Math.abs(x.d) >= 0.08)
    // keep the biggest move in any 24h window so markers don't stack
    .reduce<{ t: number; p: number; from: number; d: number }[]>((acc, x) => {
      const last = acc[acc.length - 1];
      if (last && x.t - last.t < 86400) { if (Math.abs(x.d) > Math.abs(last.d)) acc[acc.length - 1] = x; return acc; }
      return [...acc, x];
    }, []).slice(-3), [hist]);
  const underAt = (t: number) => under?.length ? under.reduce((a, x) => Math.abs(x.t - t) < Math.abs(a.t - t) ? x : a).p : null;
  const underMove = (t: number) => { const a = underAt(Math.min(t, now) - 86400), b = underAt(Math.min(t, now)); return a && b ? b / a - 1 : null; };
  const priceAt = (t: number) => (hist ?? []).reduce<Pt | null>((a, x) => x.t <= t ? x : a, null)?.p ?? hist?.[0]?.p ?? null;
  const day = hist && hist.length > 1 ? priceAt(now - 86400) : null;
  const d24 = day != null && mid != null ? mid - day : null;
  const assetName = touch?.[1] ?? null;

  const crumb = <><Link href="/markets">Markets</Link> <span className="faint">/</span> <b>{m?.question ?? '…'}</b></>;
  if (err) return <AppShell active="Markets" crumb={crumb}><p className="card empty">{err} <Link className="btn" href="/markets">Back to markets</Link></p></AppShell>;

  const finding = !m ? null : <>
    {multi && book?.outcome ? <>Leading: <b>{book.outcome}</b> at <b>{pct(mid ?? 0, 1)}</b>. </> : <>Trading at <b>{mid != null ? pct(mid, 1) : '—'}</b>. </>}
    {d24 != null && Math.abs(d24) >= 0.02 ? <>{d24 > 0 ? 'Up' : 'Down'} {Math.abs(d24 * 100).toFixed(0)} points in 24h{under && assetName ? ` while ${assetName} ${(underMove(now) ?? 0) < 0 ? 'fell' : 'rose'} ${Math.abs((underMove(now) ?? 0) * 100).toFixed(1)}%` : ''}. </> : 'Little changed in 24h. '}
    {fair != null && <>Crada&apos;s fair value is <b>{pct(fair)}</b>.</>}
  </>;

  return (
    <AppShell active="Markets" crumb={crumb}>
      <div className="title-row">
        <div><h1 className="t-title">{m?.question ?? 'Loading…'}</h1><p className="finding">{finding}</p></div>
        <div className="stamp hide-sm"><span>Polymarket{em ? ' · CoinGecko' : ''}</span>
          <button className="btn" onClick={() => navigator.share?.({ title: m?.question, url: location.href }).catch(() => {}) ?? navigator.clipboard.writeText(location.href)}>Share</button></div>
      </div>

      <section className="card kpis" style={{ marginTop: 20, ['--n' as string]: em ? 5 : 4 }} aria-label="Prices">
        <div><div className="l">{multi ? `Chance: ${book?.outcome ?? 'leader'}` : 'Chance'}</div><div className="v">{mid != null ? pct(mid, 1) : '—'}</div><div className="d">{bestBid != null || bestAsk != null ? `${bestBid != null ? cents(bestBid) : '—'} bid · ${bestAsk != null ? cents(bestAsk) : '—'} ask` : 'Polymarket'}</div></div>
        {em && <div><div className="l">Crada fair</div><div className="v ink-accent">{fair != null ? pct(fair, 1) : '—'}</div><div className="d">at {A?.vol ? (A.vol * 100).toFixed(1) : '—'}% realised vol</div></div>}
        <div><div className="l">Total traded</div><div className="v">{m ? usdK(m.volume) : '—'}</div><div className="d">all time</div></div>
        <div><div className="l">Liquidity</div><div className="v">{m && m.liquidity ? usdK(m.liquidity) : '—'}</div><div className="d">in the book</div></div>
        <div><div className="l">Closes</div><div className="v">{m ? new Date(m.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}</div><div className="d">{m ? `${daysUntil(Date.parse(m.endDate) / 1000)} days left` : ''}</div></div>
      </section>

      <div className="row">
        <section className="card">
          <div className="card-h"><h2>Price, and what moved it</h2><span className="meta">{multi && book?.outcome ? `${book.outcome} · ` : ''}last 30 days{em ? ` · with ${assetName} price` : ''}</span></div>
          <div className="card-b">
            {hist ? <PriceChart series={hist} under={under} underLabel={`${assetName} price`} fair={fair} marks={moves.map(x => ({ t: x.t, label: '' }))} /> : <Skeleton rows={6} />}
            {moves.length > 0 && <div style={{ marginTop: 14 }}>
              <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Moments that moved it</div>
              {moves.map((x, i) => {
                const u = underMove(x.t);
                return <div key={x.t} style={{ display: 'grid', gridTemplateColumns: '28px 1fr auto', gap: 12, alignItems: 'center', padding: '9px 0', borderTop: '1px solid var(--rule)' }}>
                  <span className="num" style={{ width: 20, height: 20, borderRadius: '50%', border: '1px solid var(--accent-ink)', color: 'var(--accent-ink)', fontSize: 11, lineHeight: '18px', textAlign: 'center' }}>{i + 1}</span>
                  <span>{shortDate(x.t)} · chance {x.d > 0 ? 'jumped' : 'fell'} from {cents(x.from)} to {cents(x.p)}</span>
                  <span className="num" style={{ textAlign: 'right' }}>{x.d > 0 ? '+' : '−'}{Math.abs(x.d * 100).toFixed(0)} pts<br /><span className="muted" style={{ fontSize: 12 }}>{u != null && em ? `${em.asset} ${u >= 0 ? '+' : '−'}${Math.abs(u * 100).toFixed(1)}%` : ''}</span></span>
                </div>;
              })}
            </div>}
            <p className="note" style={{ marginTop: 10 }}>Polymarket prices{em ? `; ${assetName} price by CoinGecko API` : ''}.</p>
          </div>
        </section>

        <div className="stack">
        <JupiterTrade polymarketId={id} />
        <section className="card">
          <div className="card-h"><h2>Order book</h2><span className="meta">Polymarket · {multi && book?.outcome ? book.outcome : 'YES'}</span></div>
          <div className="card-b">
            {!book ? <Skeleton rows={6} /> : (() => {
              const qmax = Math.max(1, ...book.bids.slice(0, 6).map(x => x[1]), ...book.asks.slice(0, 6).map(x => x[1]));
              const lvl = ([p, q]: [number, number], color: string, right: boolean) => (
                <div key={p} style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', padding: '3px 6px' }} className="num">
                  <i style={{ position: 'absolute', top: 1, bottom: 1, [right ? 'right' : 'left']: 0, width: `${(q / qmax * 100).toFixed(0)}%`, background: color, opacity: 0.22 }} />
                  <span style={{ position: 'relative' }}>{(p * 100).toFixed(1)}¢</span><span style={{ position: 'relative' }}>{Math.round(q).toLocaleString()}</span>
                </div>
              );
              return <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 12 }}>
                  <div><div className="faint" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span>Bids</span><span>Shares</span></div>{book.bids.slice(0, 6).map(b => lvl(b, 'var(--pos)', true))}</div>
                  <div><div className="faint" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span>Asks</span><span>Shares</span></div>{book.asks.slice(0, 6).map(a => lvl(a, 'var(--neg)', false))}</div>
                </div>
                {bestBid != null && bestAsk != null && <p className="note" style={{ textAlign: 'center', marginTop: 8 }}>Spread {((bestAsk - bestBid) * 100).toFixed(1)}¢ · mid {pct(mid ?? 0, 1)}</p>}
                <div className="muted" style={{ fontSize: 12, margin: '14px 0 4px' }}>Last trades</div>
                {book.trades.length === 0 && <p className="note">No recent trades.</p>}
                {book.trades.slice(0, 8).map((x, i) => (
                  <div key={i} className="num" style={{ display: 'grid', gridTemplateColumns: '64px 1fr auto auto', gap: 12, fontSize: 12, lineHeight: '24px' }}>
                    <span className="faint">{ago(x.t)}</span><span className={x.side === 'BUY' ? 'pos' : 'neg'}>{x.side === 'BUY' ? 'Bought' : 'Sold'} {x.outcome}</span>
                    <span>{cents(x.price)}</span><span className="muted" style={{ textAlign: 'right' }}>{usd(x.usd)}</span>
                  </div>
                ))}
              </>;
            })()}
          </div>
        </section>
        </div>
      </div>

      {multi && m?.outcomes && (
        <Card title="Every outcome" meta={`${m.outcomes.length} outcomes`} style={{ marginTop: 24 }}>
          {[...m.outcomes].sort((a, b) => b.probability - a.probability).slice(0, 10).map((o, i) => (
            <div key={o.name} style={{ display: 'grid', gridTemplateColumns: '1fr 80px', gap: 12, alignItems: 'center', padding: '8px 0', borderTop: i ? '1px solid var(--rule)' : 0 }}>
              <div><span>{o.name}</span><div style={{ height: 2, marginTop: 6, background: i ? '#3a3a41' : 'var(--accent)', width: `${Math.max(1, o.probability * 100)}%` }} /></div>
              <span className="num" style={{ textAlign: 'right' }}>{pct(o.probability, 1)}</span>
            </div>
          ))}
        </Card>
      )}

      <div className="row">
        <section className="card">
          <div className="card-h"><h2>News on this market</h2><span className="meta">Move in chance since each story</span></div>
          <div className="card-b">
            {!news ? <Skeleton rows={4} /> : news.length === 0 ? <p className="note">No recent news found for this market.</p> : news.map((n, i) => {
              const ref = priceAt(now - n.minsAgo * 60), d = ref != null && mid != null ? mid - ref : null;
              return (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 16px', padding: '11px 0', borderTop: i ? '1px solid var(--rule)' : 0 }}>
                  <a href={n.link} target="_blank" rel="noreferrer">{n.title.replace(/ - [^-]+$/, '')}</a>
                  <span className={`num ${d == null || Math.abs(d) < 0.01 ? 'faint' : ''}`}>{d == null ? '—' : Math.abs(d) < 0.01 ? 'flat' : `${d > 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(0)} pts`}</span>
                  <span className="note"><bdi>{n.source}</bdi> · {ago(now - n.minsAgo * 60)}</span>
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
              {m && <a className="btn primary wide" href={m.tradeUrl} target="_blank" rel="noreferrer">Buy {pick.toUpperCase()} on Polymarket</a>}
              <Link className="btn wide" href={`/kalshi/${em.ticker}`}>Compare with Kalshi</Link>
              <p className="note">Crada models the matching Kalshi contract ({em.asset} {em.label.toLowerCase()}, {daysUntil(em.closeTime)} days). Polymarket resolves on its own source; read the rules below. Not advice.</p>
            </div>
          </Card>
        ) : (
          <Card title="Trade this market" meta="Executes on Polymarket">
            <div style={{ display: 'grid', gap: 12 }}>
              {m && <a className="btn primary wide" href={m.tradeUrl} target="_blank" rel="noreferrer">Trade on Polymarket</a>}
              <button className="btn wide" onClick={() => { setAi('loading'); fetch(`/api/market/${id}/analyze`).then(r => r.json()).then(d => setAi(d.analysis ?? 'error')).catch(() => setAi('error')); }}>Explain this market</button>
              {ai === 'loading' && <p className="note">Reading the market…</p>}
              {ai === 'error' && <p className="note">Couldn&apos;t load an explanation right now.</p>}
              {ai && typeof ai === 'object' && <div><p>{ai.assessment}</p><p className="note" style={{ marginTop: 8 }}>What could move it: {ai.catalyst}</p><p className="note" style={{ marginTop: 4 }}>AI summary. Not advice.</p></div>}
            </div>
          </Card>
        )}
      </div>

      {m?.description && <Card title="How it resolves" meta="Polymarket rules" style={{ marginTop: 24 }}><p className="muted" style={{ whiteSpace: 'pre-line', maxWidth: 900 }}>{m.description.slice(0, 1200)}{m.description.length > 1200 ? '…' : ''}</p></Card>}
    </AppShell>
  );
}
