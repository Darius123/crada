'use client';

import type { ReactNode } from 'react';
import { pct } from '@/lib/format';

/** Crada's signature: market price (white dot) vs fair value (accent tick), the gap drawn in accent. */
export function GapStrip({ market, fair, width = 140 }: { market: number; fair: number; width?: number | string }) {
  const a = Math.min(market, fair) * 100, b = Math.max(market, fair) * 100;
  return (
    <div className="gap" style={{ width }} role="img" aria-label={`Market ${pct(market)}, fair ${pct(fair)}`}>
      <div className="track" />
      <div className="span" style={{ left: `${a}%`, width: `${b - a}%` }} />
      <div className="tick" style={{ left: `${fair * 100}%` }} />
      <div className="dot" style={{ left: `${market * 100}%` }} />
    </div>
  );
}

export function TitleRow({ title, finding, right }: { title: string; finding?: ReactNode; right?: ReactNode }) {
  return (
    <div className="title-row">
      <div>
        <h1 className="t-title">{title}</h1>
        {finding && <p className="finding">{finding}</p>}
      </div>
      {right && <div className="stamp hide-sm">{right}</div>}
    </div>
  );
}

export function Tabs<K extends string>({ items, value, onChange, counts }: { items: [K, string][]; value: K; onChange: (k: K) => void; counts?: Partial<Record<K, number>> }) {
  return (
    <div className="tabs" role="tablist">
      {items.map(([k, l]) => (
        <button key={k} role="tab" aria-selected={k === value} onClick={() => onChange(k)}>
          {l}{counts?.[k] != null && <span className="count">{counts[k]}</span>}
        </button>
      ))}
    </div>
  );
}

export function TextSel<K extends string>({ items, value, onChange, label }: { items: [K, string][]; value: K; onChange: (k: K) => void; label: string }) {
  return (
    <div className="textsel" role="group" aria-label={label}>
      {items.map(([k, l]) => <button key={k} aria-pressed={k === value} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

export function Card({ title, meta, children, className, style, bodyless }: { title?: ReactNode; meta?: ReactNode; children: ReactNode; className?: string; style?: React.CSSProperties; bodyless?: boolean }) {
  return (
    <section className={`card ${className ?? ''}`} style={style}>
      {title && <div className="card-h"><h2>{title}</h2>{meta && <span className="meta">{meta}</span>}</div>}
      {bodyless ? children : <div className="card-b">{children}</div>}
    </section>
  );
}

export function Venue({ name }: { name: 'Polymarket' | 'Kalshi' | string }) {
  return <span className={`venue ${name === 'Kalshi' ? 'kalshi' : ''}`}><i />{name}</span>;
}

export function Skeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="card-b" aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="skel" style={{ margin: '16px 0', width: `${70 + (i % 3) * 10}%` }} />)}
    </div>
  );
}
