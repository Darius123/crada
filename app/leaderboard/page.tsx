'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { usePrivy } from '@privy-io/react-auth';
import AppShell from '@/app/components/AppShell';
import { TitleRow, Tabs, TextSel, Card, Skeleton } from '@/app/components/terminal/ui';
import { usd, usdK, pct, ago } from '@/lib/format';

interface Trader { rank: string; proxyWallet: string; userName: string; vol: number; pnl: number; profileImage: string }
interface FollowedTrader { address: string; name: string; trades: { title: string; outcome: string; side: string; price: number; usdcSize: number; timestamp: number; slug: string }[] }
type Tab = 'polymarket' | 'following' | 'crada';
type Period = 'DAY' | 'WEEK' | 'MONTH' | 'ALL';
const PERIOD: Record<Period, string> = { DAY: 'today', WEEK: 'this week', MONTH: 'this month', ALL: 'all time' };

const short = (n: string) => n.startsWith('0x') && n.length > 20 ? `${n.slice(0, 6)}…${n.slice(-4)}` : n;

export default function LeaderboardPage() {
  const router = useRouter();
  const { user, authenticated, login } = usePrivy();
  const [tab, setTab] = useState<Tab>('polymarket');
  const [period, setPeriod] = useState<Period>('WEEK');
  const [orderBy, setOrderBy] = useState<'PNL' | 'VOL'>('PNL');
  const [traders, setTraders] = useState<Trader[] | null>(null);
  const [follows, setFollows] = useState<FollowedTrader[] | null>(null);
  const [followed, setFollowed] = useState<Set<string>>(new Set());

  const load = useCallback(() => {
    fetch(`/api/leaderboard?timePeriod=${period}&orderBy=${orderBy}&limit=50`).then(r => r.json()).then(d => setTraders(Array.isArray(d) ? d : [])).catch(() => setTraders([]));
  }, [period, orderBy]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!user?.id) return;
    fetch(`/api/trader/follow?userId=${user.id}`).then(r => r.json()).then(d => setFollowed(new Set((d.addresses ?? []).map((a: string) => a.toLowerCase())))).catch(() => {});
    if (tab === 'following') fetch(`/api/following?userId=${user.id}`).then(r => r.json()).then(d => setFollows(d.traders ?? [])).catch(() => setFollows([]));
  }, [user?.id, tab]);

  const toggleFollow = async (address: string) => {
    if (!authenticated || !user?.id) { login(); return; }
    const on = followed.has(address.toLowerCase());
    await fetch('/api/trader/follow', { method: on ? 'DELETE' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: user.id, address }) });
    setFollowed(s => { const n = new Set(s); if (on) n.delete(address.toLowerCase()); else n.add(address.toLowerCase()); return n; });
  };

  const list = traders ?? [];
  const total = list.slice(0, 10).reduce((s, x) => s + Math.max(0, x.pnl), 0);
  const top = list[0];
  const top3 = list.slice(0, 3).reduce((s, x) => s + Math.max(0, x.pnl), 0);

  return (
    <AppShell active="Leaderboard" crumb={<b>Leaderboard</b>}>
      <TitleRow
        title="Leaderboard"
        finding={tab !== 'polymarket' ? 'Top traders, and the people you follow.' : !traders ? 'Loading the top traders…' : top ? <><b>{short(top.userName || top.proxyWallet)}</b> leads {PERIOD[period]} at <b>{top.pnl >= 0 ? '+' : '−'}{usdK(Math.abs(top.pnl))}</b>{top.vol > 0 ? ` on ${usdK(top.vol)} traded` : ''}.{total > 0 ? ` The top three took ${pct(top3 / total)} of the top ten's profit.` : ''}</> : 'No traders for this period.'}
        right={<span>Source: Polymarket</span>}
      />

      <div className="bar-row">
        <Tabs<Tab> items={[['polymarket', 'Polymarket'], ['following', 'Following'], ['crada', 'Crada traders']]} value={tab} onChange={setTab} counts={{ following: followed.size }} />
        {tab === 'polymarket' && <div style={{ display: 'flex', gap: 24, padding: '6px 0' }}>
          <TextSel<Period> label="Period" items={[['DAY', '1D'], ['WEEK', '7D'], ['MONTH', '30D'], ['ALL', 'All']]} value={period} onChange={p => { setTraders(null); setPeriod(p); }} />
          <TextSel<'PNL' | 'VOL'> label="Rank by" items={[['PNL', 'Profit'], ['VOL', 'Volume']]} value={orderBy} onChange={o => { setTraders(null); setOrderBy(o); }} />
        </div>}
      </div>

      {tab === 'polymarket' && (
        <div className="row">
          <section className="card">
            <div className="card-h"><h2>Top {Math.min(50, list.length) || ''} by {orderBy === 'PNL' ? 'profit' : 'volume'}, {PERIOD[period]}</h2></div>
            {!traders ? <Skeleton rows={10} /> : (
              <table style={{ marginTop: 8 }}>
                <thead><tr><th>Trader</th><th className="r">Profit</th><th className="r hide-sm">Volume</th><th className="r hide-md">Profit per $ traded</th><th className="hide-sm" /></tr></thead>
                <tbody>
                  {list.length === 0 && <tr><td colSpan={5} className="muted" style={{ height: 56 }}>No traders for this period.</td></tr>}
                  {list.map(x => (
                    <tr key={x.proxyWallet} className="link" onClick={() => router.push(`/trader/${x.proxyWallet}`)}>
                      <td><div className="qcell">
                        <span className="num faint" style={{ width: 28 }}>{x.rank}</span>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {x.profileImage ? <img src={x.profileImage} alt="" style={{ borderRadius: '50%' }} /> : <span className="ph" style={{ borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 12, color: 'var(--muted)' }}>{(x.userName || '?').replace(/^0x/, '').slice(0, 1).toUpperCase()}</span>}
                        <span className="q" style={{ maxWidth: 'min(360px, 34vw)' }}>{short(x.userName || x.proxyWallet)}</span>
                      </div></td>
                      <td className={`r num ${x.pnl >= 0 ? 'pos' : 'neg'}`}>{x.pnl >= 0 ? '+' : '−'}{usd(Math.abs(x.pnl))}</td>
                      <td className="r num hide-sm">{x.vol > 0 ? usd(x.vol) : <span className="faint">—</span>}</td>
                      <td className="r num hide-md">{x.vol > 0 ? (x.pnl / x.vol).toFixed(2) : <span className="faint">—</span>}</td>
                      <td className="r hide-sm"><button className="btn" style={{ height: 28 }} onClick={e => { e.stopPropagation(); toggleFollow(x.proxyWallet); }}>{followed.has(x.proxyWallet.toLowerCase()) ? 'Following' : 'Follow'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <Card title="Where the profit went" meta="Share of the top ten's profit">
            {!traders ? <Skeleton rows={6} /> : total <= 0 ? <p className="note">No profit to split this period.</p> : list.slice(0, 10).filter(x => x.pnl > 0).map((x, i) => (
              <div key={x.proxyWallet} style={{ padding: '5px 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><span>{short(x.userName || x.proxyWallet)}</span><span className="num">{pct(x.pnl / total, 1)}</span></div>
                <div style={{ height: 2, marginTop: 4, background: i ? '#3a3a41' : 'var(--accent)', width: `${(x.pnl / list[0].pnl * 100).toFixed(1)}%` }} />
              </div>
            ))}
          </Card>
        </div>
      )}

      {tab === 'following' && (
        <Card title="Latest trades from people you follow" style={{ marginTop: 24 }}>
          {!authenticated ? <p className="muted">Sign in to follow traders and see their trades here. <button className="btn" onClick={login}>Sign in</button></p>
            : !follows ? <Skeleton rows={6} />
            : follows.length === 0 ? <p className="muted">You don&apos;t follow anyone yet. Pick a trader from the Polymarket tab and press Follow.</p>
            : follows.map(f => (
              <div key={f.address} style={{ padding: '12px 0', borderTop: '1px solid var(--rule)' }}>
                <Link href={`/trader/${f.address}`} style={{ fontWeight: 600 }}>{short(f.name)}</Link>
                {f.trades.slice(0, 3).map((t, i) => (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 16, padding: '6px 0' }}>
                    <span className="muted">{t.side === 'BUY' ? 'Bought' : 'Sold'} {t.outcome} · {t.title}</span>
                    <span className="num">{usd(t.usdcSize)}</span><span className="note">{ago(t.timestamp)}</span>
                  </div>
                ))}
              </div>
            ))}
        </Card>
      )}

      {tab === 'crada' && (
        <Card title="Crada traders" style={{ marginTop: 24 }}>
          <p className="muted">Rankings for people who trade through Crada will appear here once in-app trading is live. Until then, the Polymarket tab shows the top traders across the market.</p>
        </Card>
      )}
    </AppShell>
  );
}
