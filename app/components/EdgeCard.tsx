'use client';

import { useEffect, useState } from 'react';
import { hedgeFor, type EdgeMarket } from '@/lib/edge';
import type { PerpStats } from '@/lib/phoenix';

interface Props {
  ticker: string;
  onTakeSide: (side: 'yes' | 'no') => void;
}

interface AssetInfo { spot: number | null; vol: number | null; perp: PerpStats | null }

const pct = (p: number) => `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;
const usd = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: n < 10 ? 2 : 0 });
const STAKES = [10, 100, 1000];

/** Funding as a crowd-positioning read. Thresholds are annualised. */
function fundingRead(f: number): string {
  if (f > 0.25) return 'Longs are crowded and paying up.';
  if (f > 0.05) return 'Longs paying a normal premium.';
  if (f < -0.05) return 'Shorts are crowded and paying up.';
  return 'Positioning is balanced.';
}

/** Crada Edge fair-value card for a single crypto price market. Renders nothing for non-crypto markets. */
export default function EdgeCard({ ticker, onTakeSide }: Props) {
  const [m, setM] = useState<EdgeMarket | null>(null);
  const [asset, setAsset] = useState<AssetInfo | null>(null);
  const [stake, setStake] = useState(100);

  useEffect(() => {
    fetch(`/api/edge?ticker=${encodeURIComponent(ticker)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d?.market) return;
        setM(d.market); setAsset(d.asset ?? null);
      })
      .catch(() => {});
  }, [ticker]);

  if (!m) return null;

  const hasEdge = m.edge > 0.01 && m.side;
  const sideColor = m.side === 'yes' ? '#4ade80' : '#f87171';
  const marketP = m.mid ?? m.yesAsk ?? 0;
  const perp = asset?.perp ?? null;
  const hedge = hasEdge && asset?.spot && asset.vol ? hedgeFor(m, m.side!, stake, asset.spot, asset.vol) : null;
  const unitDp = m.asset === 'BTC' ? 4 : m.asset === 'ETH' ? 3 : 2;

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

      {/* Perps hedge (Phoenix) */}
      {hedge && perp && (
        <div className="mt-5 rounded-xl p-4" style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.08)' }}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: '#fb923c' }}>Hedge with perps</p>
            <div className="flex gap-1">
              {STAKES.map(s => (
                <button key={s} onClick={() => setStake(s)}
                  className="px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors"
                  style={stake === s ? { background: 'rgba(251,146,60,0.2)', color: '#fdba74' } : { background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.45)' }}>
                  ${s.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          <p className="text-[13px] mt-3 leading-relaxed" style={{ color: 'rgba(255,255,255,0.75)' }}>
            Bet on the mispricing, not on {m.asset}&apos;s direction. With {usd(stake)} in {m.side!.toUpperCase()},{' '}
            <b style={{ color: hedge.direction === 'long' ? '#4ade80' : '#f87171' }}>
              {hedge.direction} {hedge.units.toFixed(unitDp)} {m.asset}-PERP
            </b>{' '}
            <span style={{ color: 'rgba(255,255,255,0.45)' }}>(≈{usd(hedge.notional)})</span> on Phoenix.
          </p>

          <div className="grid grid-cols-3 gap-3 mt-3 text-[11px]">
            <div>
              <p className="uppercase tracking-widest text-[9px]" style={{ color: 'rgba(255,255,255,0.35)' }}>Perp mark</p>
              <p className="font-mono tabular-nums mt-0.5">{usd(perp.mark)}</p>
            </div>
            <div>
              <p className="uppercase tracking-widest text-[9px]" style={{ color: 'rgba(255,255,255,0.35)' }}>Funding / yr</p>
              <p className="font-mono tabular-nums mt-0.5" style={{ color: perp.fundingAnnualized >= 0 ? '#4ade80' : '#f87171' }}>
                {perp.fundingAnnualized >= 0 ? '+' : ''}{(perp.fundingAnnualized * 100).toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="uppercase tracking-widest text-[9px]" style={{ color: 'rgba(255,255,255,0.35)' }}>24h volume</p>
              <p className="font-mono tabular-nums mt-0.5">{usd(perp.dayVolumeUsd / 1e6)}M</p>
            </div>
          </div>
          <p className="text-[11px] mt-2" style={{ color: 'rgba(255,255,255,0.45)' }}>{fundingRead(perp.fundingAnnualized)}</p>

          <div className="flex gap-2 mt-4">
            <a href={perp.url} target="_blank" rel="noreferrer"
              className="flex-1 py-2.5 rounded-lg text-center text-[12px] font-bold transition-opacity hover:opacity-90"
              style={{ background: '#fb923c', color: '#050505' }}>
              Hedge on Phoenix →
            </a>
            <a href="https://www.solflare.com/perps/" target="_blank" rel="noreferrer"
              className="flex-1 py-2.5 rounded-lg text-center text-[12px] font-bold transition-colors"
              style={{ background: 'rgba(252,211,77,0.08)', color: '#fcd34d', border: '1px solid rgba(252,211,77,0.3)' }}>
              or in Solflare →
            </a>
          </div>
          <p className="text-[10px] mt-2" style={{ color: 'rgba(255,255,255,0.3)' }}>
            Delta hedge at today&apos;s spot. Re-hedge as price moves. Phoenix is unavailable in the US and UK.
          </p>
        </div>
      )}

      <p className="text-[10px] mt-3" style={{ color: 'rgba(255,255,255,0.3)' }}>
        {asset?.spot ? `Spot ${usd(asset.spot)}` : ''}{asset?.vol ? ` · ${(asset.vol * 100).toFixed(0)}% realised vol` : ''} · Data by CoinGecko API · Perps data by Phoenix · Not advice
      </p>
    </div>
  );
}
