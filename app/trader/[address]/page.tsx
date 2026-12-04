'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { usePrivy } from '@privy-io/react-auth';
import AppShell from '@/app/components/AppShell';
import { Card, Skeleton } from '@/app/components/terminal/ui';
import { usd, cents, ago } from '@/lib/format';

interface Activity { type: string; side: string; title: string; outcome: string; price: number; usdcSize: number; timestamp: number; slug?: string; eventSlug?: string; icon?: string; name?: string; pseudonym?: string; profileImage?: string }
interface Position { title: string; outcome: string; size: number; avgPrice: number; curPrice: number; currentValue: number; cashPnl: number; percentPnl: number; slug?: string; eventSlug?: string; icon?: string }

export default function TraderPage() {
  const { address } = useParams<{ address: string }>();
  const { user } = usePrivy();
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [positions, setPositions] = useState<Position[] | null>(null);
  const [plan, setPlan] = useState<string>('free');
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [upsell, setUpsell] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`/api/trader/${address}`).then(r => r.json()).then(d => { setActivity(d.activity ?? []); setPositions(d.positions ?? []); })
      .catch(() => { setActivity([]); setPositions([]); });
  }, [address]);

  useEffect(() => {
    if (!user?.id) return;
    Promise.all([
      fetch(`/api/subscription/status?userId=${user.id}`).then(r => r.json()),
      fetch(`/api/trader/follow?userId=${user.id}&address=${address}`).then(r => r.json()),
    ]).then(([sub, f]) => { setPlan(sub.plan ?? 'free'); setFollowing(!!f.following); }).catch(() => {});
  }, [user?.id, address]);

  const toggleFollow = async () => {
    if (!user?.id) return;
    setBusy(true);
    await fetch('/api/trader/follow', { method: following ? 'DELETE' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: user.id, address }) }).catch(() => {});
    setFollowing(f => !f); setBusy(false);
  };

  const who = activity?.find(a => a.name || a.pseudonym);
  const name = who?.name || who?.pseudonym || `${address.slice(0, 6)}…${address.slice(-4)}`;
  const open = (positions ?? []).filter(p => p.currentValue > 0.01).sort((a, b) => b.currentValue - a.currentValue);
  const value = open.reduce((s, p) => s + p.currentValue, 0);
  const pnl = open.reduce((s, p) => s + p.cashPnl, 0);
  const trades = (activity ?? []).filter(a => a.type === 'TRADE');
  const traded = trades.reduce((s, a) => s + a.usdcSize, 0);
  const biggest = [...open].sort((a, b) => b.currentValue - a.currentValue)[0];
  const pmLink = (x: { eventSlug?: string; slug?: string }) => `https://polymarket.com/event/${x.eventSlug || x.slug}`;

  return (
    <AppShell active="Leaderboard" crumb={<><Link href="/leaderboard">Leaderboard</Link> <span className="faint">/</span> <b>{name}</b></>}>
      <div className="title-row">
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {who?.profileImage ? <img src={who.profileImage} alt="" width={48} height={48} style={{ borderRadius: '50%', objectFit: 'cover' }} /> : null}
          <div>
            <h1 className="t-title">{name}</h1>
            <p className="finding">
              {!positions ? 'Loading this trader…' : open.length ? <>Holding <b>{usd(value)}</b> across {open.length} open positions, <b className={pnl >= 0 ? 'pos' : 'neg'}>{pnl >= 0 ? 'up' : 'down'} {usd(Math.abs(pnl))}</b> on them.{biggest ? <> Biggest bet: <b>{biggest.outcome}</b> on {biggest.title}.</> : null}</> : 'No open positions right now.'}
            </p>
          </div>
        </div>
        <div className="stamp" style={{ flexWrap: 'wrap' }}>
          <button className="btn num" onClick={() => { navigator.clipboard.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : `${address.slice(0, 6)}…${address.slice(-4)}`}</button>
          <button className={`btn ${following ? '' : 'primary'}`} disabled={busy} onClick={toggleFollow}>{following ? 'Following' : 'Follow'}</button>
        </div>
      </div>

      <section className="card kpis" style={{ marginTop: 20 }} aria-label="Summary">
        <div><div className="l">Open positions value</div><div className="v">{positions ? usd(value) : '—'}</div><div className="d">marked to market</div></div>
        <div><div className="l">Open P&amp;L</div><div className={`v ${positions && pnl !== 0 ? (pnl > 0 ? 'pos' : 'neg') : ''}`}>{positions ? `${pnl >= 0 ? '+' : '−'}${usd(Math.abs(pnl))}` : '—'}</div><div className="d">on open positions</div></div>
        <div><div className="l">Recent trades</div><div className="v">{activity ? trades.length : '—'}</div><div className="d">last 50 actions</div></div>
        <div><div className="l">Traded recently</div><div className="v">{activity ? usd(traded) : '—'}</div><div className="d">across those trades</div></div>
      </section>

      <div className="row">
        <section className="card">
          <div className="card-h"><h2>Open positions</h2><span className="meta">Polymarket</span></div>
          {!positions ? <Skeleton rows={8} /> : open.length === 0 ? <p className="empty">No open positions.</p> : (
            <table style={{ marginTop: 8 }}>
              <thead><tr><th>Market</th><th>Side</th><th className="r hide-md">Avg</th><th className="r hide-sm">Now</th><th className="r hide-sm">Value</th><th className="r">P&amp;L</th><th /></tr></thead>
              <tbody>
                {open.slice(0, 25).map((p, i) => (
                  <tr key={i}>
                    <td style={{ whiteSpace: 'normal' }}><div className="qcell">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.icon ? <img src={p.icon} alt="" /> : <span className="ph" />}<span style={{ maxWidth: 320 }}>{p.title}</span></div></td>
                    <td><span className={p.outcome.toLowerCase() === 'no' ? 'side-no' : 'side-yes'}>{p.outcome}</span></td>
                    <td className="r num hide-md">{cents(p.avgPrice)}</td>
                    <td className="r num hide-sm">{(p.curPrice * 100).toFixed(1)}¢</td>
                    <td className="r num hide-sm">{usd(p.currentValue)}</td>
                    <td className={`r num ${p.cashPnl >= 0 ? 'pos' : 'neg'}`}>{p.cashPnl >= 0 ? '+' : '−'}{usd(Math.abs(p.cashPnl))}</td>
                    <td className="r">{plan === 'free'
                      ? <button className="btn" style={{ height: 28 }} onClick={() => setUpsell(true)}>Copy trade</button>
                      : <a className="btn" style={{ height: 28 }} href={pmLink(p)} target="_blank" rel="noreferrer">Copy trade</a>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <Card title="Latest activity" meta="Polymarket">
          {!activity ? <Skeleton rows={8} /> : activity.length === 0 ? <p className="note">No recent activity.</p> : activity.slice(0, 14).map((a, i) => (
            <a key={i} href={pmLink(a)} target="_blank" rel="noreferrer" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 12px', padding: '9px 0', borderTop: i ? '1px solid var(--rule)' : 0 }}>
              <span style={{ fontWeight: 500 }}>{a.title}</span>
              <span className="num">{usd(a.usdcSize)}</span>
              <span className="note">{a.type === 'TRADE' ? `${a.side === 'BUY' ? 'Bought' : 'Sold'} ${a.outcome} at ${cents(a.price)}` : a.type.toLowerCase()}</span>
              <span className="note" style={{ textAlign: 'right' }}>{ago(a.timestamp)}</span>
            </a>
          ))}
        </Card>
      </div>

      {upsell && (
        <div role="dialog" aria-modal="true" aria-labelledby="upH" style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.7)' }} onClick={() => setUpsell(false)}>
          <div className="card" style={{ width: 'min(400px, 92vw)', padding: 24, boxShadow: '0 24px 60px rgba(0,0,0,.6)' }} onClick={e => e.stopPropagation()}>
            <h2 id="upH" style={{ fontSize: 16, fontWeight: 600 }}>Copy trading is on Pro and Max</h2>
            <p className="muted" style={{ marginTop: 6 }}>Upgrade to open any trader&apos;s position straight on Polymarket in one click.</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button className="btn wide" onClick={() => setUpsell(false)}>Not now</button>
              <Link className="btn wide primary" href="/pricing">See plans</Link>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
