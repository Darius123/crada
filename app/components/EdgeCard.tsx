'use client';

import { useEffect, useState } from 'react';
import type { EdgeMarket } from '@/lib/edge';

interface Props {
  ticker: string;
  onTakeSide: (side: 'yes' | 'no') => void;
}

const pct = (p: number) => `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;

/** Crada Edge fair-value card for a single crypto price market. Renders nothing for non-crypto markets. */
export default function EdgeCard({ ticker, onTakeSide }: Props) {
  const [m, setM] = useState<EdgeMarket | null>(null);
  const [vol, setVol] = useState<number | null>(null);
  const [spot, setSpot] = useState<number | null>(null);

  useEffect(() => {
    fetch(`/api/edge?ticker=${encodeURIComponent(ticker)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d?.market) return;
        setM(d.market); setVol(d.asset?.vol ?? null); setSpot(d.asset?.spot ?? null);
      })
      .catch(() => {});
  }, [ticker]);

  if (!m) return null;

  const hasEdge = m.edge > 0.01 && m.side;
  const sideColor = m.side === 'yes' ? '#4ade80' : '#f87171';
  const marketP = m.mid ?? m.yesAsk ?? 0;

  return (
    <div className="rounded-2xl p-5 md:p-6"
      style={{ background: 'linear-gradient(135deg, rgba(124,58,237,0.14), rgba(124,58,237,0.03))', border: '1px solid rgba(124,58,237,0.35)' }}>
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: '#a78bfa' }}>Crada Edge</p>
        <a href="/edge" className="text-[10px] uppercase tracking-widest hover:text-white transition-colors" style={{ color: 'rgba(255,255,255,0.4)' }}>
          All edges →
        </a>
      </div>

      <div className="grid grid-cols-3 gap-4 mt-4">
        <div>
          <p className="text-[10px] uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.4)' }}>Market</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{pct(marketP)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.4)' }}>Fair value</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1" style={{ color: '#c4b5fd' }}>{pct(m.fair)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.4)' }}>Edge</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1" style={{ color: hasEdge ? sideColor : 'rgba(255,255,255,0.4)' }}>
            {m.edge >= 0 ? '+' : ''}{(m.edge * 100).toFixed(1)}
          </p>
        </div>
      </div>

      <p className="text-[12px] mt-4 leading-relaxed" style={{ color: 'rgba(255,255,255,0.55)' }}>
        {hasEdge
          ? <>The order book is {m.side === 'no' ? 'overpricing' : 'underpricing'} YES. Buying <b style={{ color: sideColor }}>{m.side?.toUpperCase()}</b> at
              {' '}{pct(m.side === 'yes' ? m.yesAsk ?? 0 : m.noAsk ?? 0)} is worth {pct(m.side === 'yes' ? m.fair : 1 - m.fair)} by our model.</>
          : <>Priced fairly after the spread. No trade here.</>}
      </p>

      {hasEdge && (
        <button onClick={() => onTakeSide(m.side!)}
          className="w-full mt-4 py-3 rounded-xl text-sm font-bold transition-opacity hover:opacity-90"
          style={{ background: sideColor, color: '#050505' }}>
          Take the edge: buy {m.side!.toUpperCase()}
        </button>
      )}

      <p className="text-[10px] mt-3" style={{ color: 'rgba(255,255,255,0.3)' }}>
        {spot ? `Spot $${spot.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : ''}{vol ? ` · ${(vol * 100).toFixed(0)}% realised vol` : ''} · Data by CoinGecko API · Not advice
      </p>
    </div>
  );
}
