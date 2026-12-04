'use client';

import { useEffect, useRef, useState } from 'react';
import { pct, shortDate, usd } from '@/lib/format';

export interface Pt { t: number; p: number }
export interface Mark { t: number; label: string }

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(800);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const niceMax = (v: number) => [0.1, 0.2, 0.25, 0.5, 0.75, 1].find(x => x >= v * 1.08) ?? 1;

/**
 * Market chance over time, with an optional second panel for the underlying (e.g. BTC price)
 * on the same time axis, a dashed fair-value line, and numbered markers on the days that moved it.
 */
export function PriceChart({ series, under, underLabel, fair, marks = [], height = 200 }: {
  series: Pt[]; under?: Pt[]; underLabel?: string; fair?: number | null; marks?: Mark[]; height?: number;
}) {
  const [ref, W] = useWidth<HTMLDivElement>();
  if (series.length < 2) return <div ref={ref} className="empty">Not enough trading history yet.</div>;
  const L = 44, R = under ? 64 : 56, T = marks.length ? 26 : 10, h1 = height, gap = 26, h2 = under ? 84 : 0, B = 22;
  const t0 = series[0].t, t1 = series[series.length - 1].t;
  const X = (t: number) => L + (t - t0) / (t1 - t0 || 1) * (W - L - R);
  const ymax = niceMax(Math.max(...series.map(s => s.p), fair ?? 0));
  const step = ymax <= 0.25 ? 0.05 : ymax <= 0.5 ? 0.1 : 0.25;
  const Y1 = (v: number) => T + (1 - v / ymax) * h1;
  const yt: number[] = []; for (let v = 0; v <= ymax + 1e-9; v += step) yt.push(+v.toFixed(2));
  const u = (under ?? []).filter(x => x.t >= t0 - 86400 && x.t <= t1 + 86400);
  const ustep = 10 ** Math.floor(Math.log10(Math.max(1, (Math.max(...u.map(x => x.p), 1) - Math.min(...u.map(x => x.p), 0)) / 2)));
  const umin = u.length ? Math.floor(Math.min(...u.map(x => x.p)) / ustep) * ustep : 0;
  const umax = u.length ? Math.ceil(Math.max(...u.map(x => x.p)) / ustep) * ustep : 1;
  const Y2 = (v: number) => T + h1 + gap + (1 - (v - umin) / (umax - umin || 1)) * h2;
  const ut: number[] = []; if (u.length) for (let v = umin; v <= umax + 1e-9; v += ustep) ut.push(v);
  const H = T + h1 + (under ? gap + h2 : 0) + B;
  // one date label per ~90px, between 3 and 6 labels, so they never collide on a phone
  const xstep = Math.ceil(series.length / Math.max(3, Math.min(6, Math.floor((W - L - R) / 90))));
  const clampX = (t: number) => Math.max(L, Math.min(X(t), W - R));
  return (
    <div ref={ref}>
      <svg className="chart" width={W} height={H} role="img" aria-label={`Chance over time${under ? ` with ${underLabel}` : ''}`}>
        {yt.map(v => <g key={v}><line className="grid" x1={L} x2={W - R} y1={Y1(v)} y2={Y1(v)} /><text x={L - 8} y={Y1(v) + 4} textAnchor="end">{Math.round(v * 100)}%</text></g>)}
        {ut.map(v => <g key={v}><line className="grid" x1={L} x2={W - R} y1={Y2(v)} y2={Y2(v)} /><text x={W - R + 8} y={Y2(v) + 4}>{v >= 1000 ? `$${v / 1000}K` : usd(v)}</text></g>)}
        {fair != null && <g><line x1={L} x2={W - R} y1={Y1(fair)} y2={Y1(fair)} stroke="#b9a0ff" strokeDasharray="4 4" /><text x={W - R + 6} y={Y1(fair) + 4} style={{ fill: '#b9a0ff' }}>Fair {pct(fair)}</text></g>}
        <polyline fill="none" stroke="#7c3aed" strokeWidth={2} points={series.map(s => `${X(s.t).toFixed(1)},${Y1(s.p).toFixed(1)}`).join(' ')} />
        {u.length > 1 && <polyline fill="none" stroke="#8d8f95" strokeWidth={1.5} points={u.map(s => `${clampX(s.t).toFixed(1)},${Y2(s.p).toFixed(1)}`).join(' ')} />}
        {series.map((s, i) => (i % xstep === 0 && i < series.length - xstep / 2) ? <text key={s.t} x={X(s.t)} y={H - 6} textAnchor="middle">{shortDate(s.t - 6 * 3600)}</text> : null)}
        {marks.filter((m, i) => i === 0 || X(m.t) - X(marks[i - 1].t) >= 22).map(m => (
          <g key={m.t}>
            <line x1={X(m.t)} x2={X(m.t)} y1={T - 4} y2={T + h1 + (under ? gap + h2 : 0)} stroke="#3a3a41" />
            <circle cx={X(m.t)} cy={T - 14} r={9} fill="#000" stroke="#b9a0ff" />
            <text x={X(m.t)} y={T - 10} textAnchor="middle" style={{ fill: '#b9a0ff', fontWeight: 500 }}>{marks.indexOf(m) + 1}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}
