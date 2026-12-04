'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Space_Grotesk, Inter } from 'next/font/google';
import { bestEdge, fairValue, type Asset, type EdgeMarket } from '@/lib/edge';
import type { PerpStats } from '@/lib/phoenix';

const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], weight: ['400', '500', '600', '700'] });
const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600'] });

type AssetInfo = Record<Asset, { spot: number | null; change24h: number; vol: number | null; perp: PerpStats | null }>;

const ASSET_COLORS: Record<Asset, string> = { BTC: '#f7931a', ETH: '#8c8cf7', SOL: '#14f195' };
const KIND_LABEL = { terminal: 'Price at expiry', 'touch-up': 'Touch ↑', 'touch-down': 'Touch ↓' } as const;

const pct = (p: number) => `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;
const usd = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: n < 10 ? 2 : 0 });
const daysLeft = (t: number) => Math.max(0, Math.round((t - Date.now() / 1000) / 86400));

export default function EdgePage() {
  const router = useRouter();
  const [assets, setAssets] = useState<AssetInfo | null>(null);
  const [markets, setMarkets] = useState<EdgeMarket[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [assetFilter, setAssetFilter] = useState<'ALL' | Asset>('ALL');
  const [onlyEdge, setOnlyEdge] = useState(true);
  const [volMult, setVolMult] = useState(1);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch('/api/edge')
        .then(r => r.json())
        .then(d => {
          if (!alive) return;
          if (d.error) { setError(d.error); return; }
          setAssets(d.assets); setMarkets(d.markets); setUpdatedAt(d.updatedAt); setError(null);
        })
        .catch(() => alive && setError('Could not reach the Edge engine.'));
    load();
    const id = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  // Re-price every market client-side when the user changes the vol assumption.
  const rows = useMemo(() => {
    if (!assets) return [];
    return markets
      .map(m => {
        const a = assets[m.asset];
        if (!a.spot || !a.vol) return m;
        const fair = fairValue(m, a.spot, a.vol * volMult);
        return { ...m, fair, ...bestEdge(fair, m.yesAsk, m.noAsk) };
      })
      .filter(m => assetFilter === 'ALL' || m.asset === assetFilter)
      .filter(m => !onlyEdge || m.edge > 0.01)
      .sort((a, b) => b.edge - a.edge);
  }, [markets, assets, volMult, assetFilter, onlyEdge]);

  const positive = rows.filter(r => r.edge > 0.01).length;

  return (
    <div className={`${inter.className} min-h-screen bg-black text-white`}>
      {/* Header */}
      <header className="fixed top-0 inset-x-0 z-40 flex items-center justify-between px-4 md:px-12 h-16"
        style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(20px)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <button onClick={() => router.push('/')} className={`${spaceGrotesk.className} text-lg font-bold tracking-tight`}>
          CRADA<span style={{ color: '#7C3AED' }}>.</span>
        </button>
        <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full"
          style={{ background: 'rgba(124,58,237,0.12)', color: '#a78bfa', border: '1px solid rgba(124,58,237,0.3)' }}>
          Edge · Live
        </span>
      </header>

      <main className="pt-24 pb-24 px-4 md:px-12 max-w-[1200px] mx-auto">
        {/* Hero */}
        <p className="text-[10px] font-bold uppercase tracking-[0.25em] mb-3" style={{ color: '#7C3AED' }}>Crada Edge</p>
        <h1 className={`${spaceGrotesk.className} text-3xl md:text-5xl font-bold tracking-tight max-w-3xl`}>
          The market has a price. <span style={{ color: 'rgba(255,255,255,0.4)' }}>We have a fair value.</span>
        </h1>
        <p className="mt-4 text-sm md:text-base max-w-2xl" style={{ color: 'rgba(255,255,255,0.55)' }}>
          Every BTC, ETH and SOL prediction market, priced from live spot and volatility. Where the order book is wrong,
          Crada shows the side to take, and the Phoenix perp hedge that turns it into a pure bet on the mispricing.
        </p>

        {/* Asset strip */}
        <div className="grid grid-cols-3 gap-2 md:gap-4 mt-8">
          {(['BTC', 'ETH', 'SOL'] as Asset[]).map(a => {
            const info = assets?.[a];
            return (
              <div key={a} className="rounded-xl p-3 md:p-5" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ background: ASSET_COLORS[a] }} />
                  <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.5)' }}>{a}</span>
                </div>
                <p className={`${spaceGrotesk.className} text-lg md:text-2xl font-bold mt-2 tabular-nums`}>
                  {info?.spot ? usd(info.spot) : '—'}
                </p>
                <p className="text-[11px] mt-1 tabular-nums" style={{ color: 'rgba(255,255,255,0.45)' }}>
                  <span style={{ color: (info?.change24h ?? 0) >= 0 ? '#4ade80' : '#f87171' }}>
                    {info ? `${info.change24h >= 0 ? '+' : ''}${info.change24h.toFixed(1)}%` : ''}
                  </span>
                  {info?.vol ? <span className="hidden sm:inline"> · vol {(info.vol * volMult * 100).toFixed(0)}%</span> : null}
                </p>
                {info?.perp && (
                  <a href={info.perp.url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
                    className="hidden sm:block text-[11px] mt-2 pt-2 tabular-nums hover:text-white transition-colors"
                    style={{ borderTop: '1px solid rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.45)' }}>
                    <span style={{ color: '#fb923c' }}>Phoenix perp</span> {usd(info.perp.mark)} · funding{' '}
                    <span style={{ color: info.perp.fundingAnnualized >= 0 ? '#4ade80' : '#f87171' }}>
                      {info.perp.fundingAnnualized >= 0 ? '+' : ''}{(info.perp.fundingAnnualized * 100).toFixed(1)}%/yr
                    </span>
                  </a>
                )}
              </div>
            );
          })}
        </div>

        {/* Controls */}
        <div className="mt-6 flex flex-col md:flex-row md:items-center gap-4 md:gap-8">
          <div className="flex gap-1.5">
            {(['ALL', 'BTC', 'ETH', 'SOL'] as const).map(a => (
              <button key={a} onClick={() => setAssetFilter(a)}
                className="px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-widest transition-colors"
                style={assetFilter === a
                  ? { background: '#7C3AED', color: 'white' }
                  : { background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.5)' }}>
                {a}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-3 flex-1 max-w-md">
            <span className="text-[10px] font-bold uppercase tracking-widest whitespace-nowrap" style={{ color: 'rgba(255,255,255,0.5)' }}>
              Your vol view
            </span>
            <input type="range" min={0.5} max={2} step={0.05} value={volMult}
              onChange={e => setVolMult(parseFloat(e.target.value))}
              className="flex-1 accent-[#7C3AED]" aria-label="Volatility multiplier" />
            <span className="text-xs font-mono tabular-nums w-12 text-right">{volMult.toFixed(2)}×</span>
          </label>

          <label className="flex items-center gap-2 text-[11px] cursor-pointer" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <input type="checkbox" checked={onlyEdge} onChange={e => setOnlyEdge(e.target.checked)} className="accent-[#7C3AED]" />
            Only markets with edge
          </label>
        </div>

        <p className="mt-3 text-[11px]" style={{ color: 'rgba(255,255,255,0.35)' }}>
          {assets ? `${positive} mispriced market${positive === 1 ? '' : 's'} at ${volMult.toFixed(2)}× realised vol` : 'Pricing markets…'}
          {volMult === 1 ? ' — drag right if you think crypto is about to get wilder than the last 90 days.' : ''}
        </p>

        {error && (
          <div className="mt-6 rounded-xl p-4 text-sm" style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: '#fca5a5' }}>
            {error}
          </div>
        )}

        {/* Table header (desktop) */}
        <div className="hidden md:grid gap-x-4 mt-8 px-5 pb-3 text-[10px] font-bold uppercase tracking-widest"
          style={{ gridTemplateColumns: '5fr 2fr 1.4fr 1.4fr 1.6fr 1.6fr', color: 'rgba(255,255,255,0.35)' }}>
          <span>Market</span><span>Type</span><span className="text-right">Market</span><span className="text-right">Crada fair</span>
          <span className="text-right">Edge</span><span />
        </div>

        {/* Rows */}
        <div className="space-y-2 mt-4 md:mt-0">
          {!assets && !error && Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-16 rounded-xl animate-pulse" style={{ background: 'rgba(255,255,255,0.04)' }} />
          ))}

          {assets && rows.length === 0 && (
            <div className="rounded-xl p-8 text-center text-sm" style={{ background: 'rgba(255,255,255,0.03)', color: 'rgba(255,255,255,0.5)' }}>
              No mispriced markets at this vol view. The book agrees with the model.
            </div>
          )}

          {rows.map(m => {
            const marketP = m.side === 'no' ? 1 - (m.noAsk ?? 0) : m.yesAsk ?? 0;
            const hasEdge = m.edge > 0.01;
            const sideColor = m.side === 'yes' ? '#4ade80' : '#f87171';
            const href = `/kalshi/${m.ticker}${m.side ? `?side=${m.side}` : ''}`;
            return (
              <div key={m.ticker} onClick={() => router.push(href)}
                className="grid grid-cols-2 md:grid-cols-[5fr_2fr_1.4fr_1.4fr_1.6fr_1.6fr] gap-y-3 md:gap-x-4 items-center px-4 md:px-5 py-4 rounded-xl cursor-pointer transition-colors"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
                onMouseEnter={e => (e.currentTarget.style.borderColor = 'rgba(124,58,237,0.4)')}
                onMouseLeave={e => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)')}>
                {/* Market */}
                <div className="col-span-2 md:col-span-1 flex items-center gap-3 min-w-0">
                  <span className="text-[10px] font-bold px-2 py-1 rounded-md flex-shrink-0"
                    style={{ background: `${ASSET_COLORS[m.asset]}1a`, color: ASSET_COLORS[m.asset] }}>{m.asset}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{m.label}</p>
                    <p className="text-[11px] truncate" style={{ color: 'rgba(255,255,255,0.4)' }}>
                      {m.title} · {daysLeft(m.closeTime)}d left
                    </p>
                  </div>
                </div>
                {/* Type */}
                <span className="text-[11px]" style={{ color: 'rgba(255,255,255,0.5)' }}>{KIND_LABEL[m.kind]}</span>
                {/* Market prob */}
                <div className="text-right md:text-right">
                  <span className="md:hidden text-[10px] uppercase tracking-widest mr-2" style={{ color: 'rgba(255,255,255,0.35)' }}>Market</span>
                  <span className="text-sm font-mono tabular-nums">{pct(marketP)}</span>
                </div>
                {/* Fair */}
                <div>
                  <span className="md:hidden text-[10px] uppercase tracking-widest mr-2" style={{ color: 'rgba(255,255,255,0.35)' }}>Fair</span>
                  <span className="text-sm font-mono tabular-nums md:block md:text-right" style={{ color: '#c4b5fd' }}>{pct(m.fair)}</span>
                </div>
                {/* Edge */}
                <div className="text-right">
                  <span className="text-sm font-mono font-bold tabular-nums" style={{ color: hasEdge ? sideColor : 'rgba(255,255,255,0.3)' }}>
                    {m.edge >= 0 ? '+' : ''}{(m.edge * 100).toFixed(1)} pts
                  </span>
                </div>
                {/* CTA */}
                <div className="text-right">
                  {hasEdge && m.side ? (
                    <span className="inline-block px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider"
                      style={{ background: `${sideColor}1f`, color: sideColor, border: `1px solid ${sideColor}55` }}>
                      Buy {m.side} →
                    </span>
                  ) : (
                    <span className="text-[11px]" style={{ color: 'rgba(255,255,255,0.3)' }}>Fair</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Method */}
        <div className="mt-10 grid md:grid-cols-3 gap-4 text-[12px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-2 text-white/70">How fair value works</p>
            Driftless lognormal model. &ldquo;Price at expiry&rdquo; markets use P(S<sub>T</sub> in range); &ldquo;touch&rdquo; markets use the
            reflection principle for the chance price ever reaches the level before close.
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-2 text-white/70">How edge works</p>
            Edge = fair value minus the price you&apos;d actually pay (the ask), on whichever side is cheaper. Spread is already
            priced in. Fees are not.
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-2 text-white/70">Read this</p>
            Crypto has fatter tails than a lognormal. A big &ldquo;Buy NO&rdquo; on a crash market can mean the crowd is paying a
            crash premium, or that the crowd knows something. Models aren&apos;t advice.
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px]" style={{ color: 'rgba(255,255,255,0.35)' }}>
          <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
            Data by CoinGecko API
          </a>
          <span>Order books: Kalshi · Settlement on Solana via DFlow</span>
          <a href="https://phoenix.trade" target="_blank" rel="noreferrer" className="hover:text-white transition-colors">Perps data by Phoenix</a>
          {updatedAt && <span>Updated {new Date(updatedAt).toLocaleTimeString()}</span>}
        </div>
      </main>
    </div>
  );
}
