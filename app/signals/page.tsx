'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/app/components/AppShell';
import { TitleRow, Tabs, Card, Skeleton } from '@/app/components/terminal/ui';
import type { Signal, SignalKind } from '@/lib/signals';
import { usd, ago } from '@/lib/format';

const LABEL: Record<SignalKind, string> = { move: 'Big move', whale: 'Large trade', gap: 'Venue gap', edge: 'Edge' };
const DOT: Record<SignalKind, React.CSSProperties> = {
  move: { background: '#7c3aed' }, whale: { background: '#f5f5f6' }, gap: { border: '1.5px solid #b9a0ff' }, edge: { background: '#3fc07a' },
};
const Kind = ({ k }: { k: SignalKind }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
    <i style={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', ...DOT[k] }} />{LABEL[k]}
  </span>
);

export default function SignalsPage() {
  const router = useRouter();
  const [signals, setSignals] = useState<Signal[] | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState<'all' | SignalKind>('all');

  const load = () => fetch('/api/signals').then(r => r.json()).then(d => { setSignals(d.signals ?? []); setUpdatedAt(d.updatedAt ?? null); setError(!!d.error); }).catch(() => setError(true));
  useEffect(() => { load(); const id = setInterval(load, 60_000); return () => clearInterval(id); }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: signals?.length ?? 0 };
    signals?.forEach(s => { c[s.kind] = (c[s.kind] ?? 0) + 1; });
    return c;
  }, [signals]);
  const list = (signals ?? []).filter(s => tab === 'all' || s.kind === tab);
  const lead = signals?.find(s => s.kind === 'move' && !s.thin);
  const whales = signals?.filter(s => s.kind === 'whale') ?? [];
  const biggest = [...whales].sort((a, b) => b.size - a.size)[0];

  const size = (s: Signal) => s.sizeUnit === 'usd' ? (s.kind === 'move' ? <>{usd(s.size)} <span className="faint">traded</span></> : usd(s.size)) : s.sizeUnit === 'contracts' ? <>{Math.round(s.size).toLocaleString()} <span className="faint">contracts</span></> : <>{s.size.toFixed(1)} <span className="faint">pts</span></>;
  const when = (s: Signal) => s.at ? ago(s.at) : s.window === '24h' ? '24h' : 'now';

  return (
    <AppShell active="Signals" crumb={<b>Signals</b>}>
      <TitleRow
        title="Signals"
        finding={signals ? (lead ? <><b>{lead.title}</b> moved the most on real volume ({lead.detail.replace(/^Up|^Down/, x => x.toLowerCase())}).{biggest ? <> The largest trade was <b>{usd(biggest.size)}</b> on {biggest.title}.</> : null}</> : 'Quiet right now. Nothing has moved enough to flag.') : 'Scanning every market…'}
        right={<><span>{updatedAt ? `Updated ${new Date(updatedAt).toLocaleTimeString()}` : ''}</span><button className="btn" onClick={load}>Refresh</button></>}
      />
      <Tabs<'all' | SignalKind> items={[['all', 'All'], ['move', 'Big moves'], ['whale', 'Large trades'], ['gap', 'Venue gaps'], ['edge', 'Edges']]} value={tab} onChange={setTab} counts={signals ? counts : undefined} />

      <div className="row">
        <section className="card">
          <div className="card-h"><h2>Live feed</h2><span className="meta">{signals ? `${list.length} signals, strongest first` : ''}</span></div>
          {error && <p className="empty">Couldn&apos;t load signals. <button className="btn" onClick={load}>Retry</button></p>}
          {!signals && !error ? <Skeleton rows={8} /> : (
            <table style={{ marginTop: 8 }}>
              <thead><tr><th className="hide-sm">Signal</th><th>Market</th><th className="r">Size</th><th className="r hide-sm">When</th></tr></thead>
              <tbody>
                {list.length === 0 && <tr><td colSpan={4} className="muted" style={{ height: 56 }}>Nothing in this group right now.</td></tr>}
                {list.map(s => (
                  <tr key={s.id} className="link" onClick={() => router.push(s.href)}>
                    <td className="hide-sm"><Kind k={s.kind} /></td>
                    <td style={{ whiteSpace: 'normal' }}>
                      <span className="show-sm" style={{ fontSize: 12, marginBottom: 2 }}><Kind k={s.kind} /></span>
                      <span style={{ display: 'block', fontWeight: 500, maxWidth: 460 }}>{s.title}</span>
                      <span className="note">{s.detail}{s.thin && <span style={{ marginLeft: 6, fontSize: 11, color: '#e9b949', border: '1px solid #5a4a1c', borderRadius: 4, padding: '0 5px' }}>thin</span>}</span>
                    </td>
                    <td className="r num">{size(s)}</td>
                    <td className="r faint hide-sm">{when(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <Card title="What each signal means">
          <dl style={{ display: 'grid', gap: 14 }}>
            {([['move', 'A market moved 4 points or more in 24 hours. Moves on very little volume are marked thin, because a few small trades can push them.'],
              ['whale', 'A single trade of $20,000 or more on Polymarket. Near-certain markets (above 96% or below 4%) are left out.'],
              ['gap', 'The same question costs different amounts on Kalshi and Polymarket. Check both rules before trading it.'],
              ['edge', "Crada's fair value differs from the price by 10 points or more, after the spread."]] as [SignalKind, string][]).map(([k, d]) => (
              <div key={k}><dt style={{ fontWeight: 600 }}><Kind k={k} /></dt><dd className="muted" style={{ marginTop: 2 }}>{d}</dd></div>
            ))}
          </dl>
        </Card>
      </div>
    </AppShell>
  );
}
