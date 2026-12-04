'use client';

import { useEffect, useState } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useWallets } from '@privy-io/react-auth/solana';
import AppShell from '@/app/components/AppShell';
import { TitleRow, Card, Skeleton } from '@/app/components/terminal/ui';
import { usd, cents } from '@/lib/format';

interface Position { title: string; outcome: string; size: number; avgPrice: number; curPrice: number; currentValue: number; cashPnl: number; percentPnl: number; eventSlug?: string; slug?: string; icon?: string }

const PM_KEY = 'crada_pm_wallet';
const rpc = (body: object) => fetch('/api/solana', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());

export default function PortfolioPage() {
  const { authenticated, login, user } = usePrivy();
  const { wallets } = useWallets();
  // the Solana wallet linked to this Crada account (same as the top bar), else a connected one
  const linked = user?.linkedAccounts?.find(a => a.type === 'wallet' && 'chainType' in a && a.chainType === 'solana') as { address?: string } | undefined;
  const address = linked?.address ?? wallets[0]?.address ?? null;
  const [sol, setSol] = useState<number | null>(null);
  const [usdc, setUsdc] = useState<number | null>(null);
  const [solPrice, setSolPrice] = useState<number | null>(null);
  const [pmInput, setPmInput] = useState('');
  const [pmWallet, setPmWallet] = useState<string | null>(null);
  const [positions, setPositions] = useState<Position[] | null>(null);
  const [copied, setCopied] = useState(false);

  // Polymarket wallet to watch is remembered on this device only
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(PM_KEY); } catch { /* storage blocked */ }
    if (saved) fetch(`/api/trader/${saved}`).then(r => r.json()).then(d => { setPmWallet(saved); setPositions(d.positions ?? []); }).catch(() => setPositions([]));
  }, []);

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    Promise.all([
      rpc({ jsonrpc: '2.0', id: 1, method: 'getBalance', params: [address] }),
      rpc({ jsonrpc: '2.0', id: 2, method: 'getTokenAccountsByOwner', params: [address, { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' }, { encoding: 'jsonParsed' }] }),
      fetch('/api/edge').then(r => r.json()).catch(() => null),
    ]).then(([s, u, e]) => {
      if (cancelled) return;
      setSol((s.result?.value ?? 0) / 1e9);
      setUsdc((u.result?.value ?? []).reduce((t: number, a: { account?: { data?: { parsed?: { info?: { tokenAmount?: { uiAmount?: number } } } } } }) => t + (a.account?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0), 0));
      setSolPrice(e?.assets?.SOL?.spot ?? null);
    }).catch(() => { if (!cancelled) { setSol(0); setUsdc(0); } });
    return () => { cancelled = true; };
  }, [address]);

  const watch = (addr: string) => {
    const a = addr.trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(a)) return;
    try { localStorage.setItem(PM_KEY, a); } catch { /* storage blocked */ }
    setPmWallet(a); setPositions(null);
    fetch(`/api/trader/${a}`).then(r => r.json()).then(d => setPositions(d.positions ?? [])).catch(() => setPositions([]));
  };

  const open = (positions ?? []).filter(p => p.currentValue > 0.01);
  const posValue = open.reduce((s, p) => s + p.currentValue, 0);
  const pnl = open.reduce((s, p) => s + p.cashPnl, 0);
  const cash = (usdc ?? 0) + (sol ?? 0) * (solPrice ?? 0);
  const best = [...open].sort((a, b) => b.cashPnl - a.cashPnl)[0];

  return (
    <AppShell active="Portfolio" crumb={<b>Portfolio</b>}>
      <TitleRow
        title="Portfolio"
        finding={!authenticated && !pmWallet ? 'Sign in with your Solana wallet to see your balances, and add your Polymarket wallet to see your positions.'
          : open.length ? <>You&apos;re <b>{pnl >= 0 ? 'up' : 'down'} {usd(Math.abs(pnl), 2)}</b> across {open.length} Polymarket positions.{best && best.cashPnl > 0 ? <> Your best is <b>{best.title}</b> ({best.outcome}).</> : null}</>
          : pmWallet && positions ? 'No open Polymarket positions on this wallet.' : 'Your balances and positions, in one place.'}
        right={!authenticated ? <button className="btn primary" onClick={login}>Sign in</button> : undefined}
      />

      <section className="card kpis" style={{ marginTop: 20 }} aria-label="Summary">
        <div><div className="l">Positions value</div><div className="v">{positions ? usd(posValue, 2) : '—'}</div><div className="d">Polymarket, marked to market</div></div>
        <div><div className="l">Open P&amp;L</div><div className={`v ${positions && pnl !== 0 ? (pnl > 0 ? 'pos' : 'neg') : ''}`}>{positions ? `${pnl >= 0 ? '+' : '−'}${usd(Math.abs(pnl), 2)}` : '—'}</div><div className="d">since you entered</div></div>
        <div><div className="l">Cash</div><div className="v">{address && usdc != null ? usd(usdc, 2) : '—'}</div><div className="d">USDC on Solana</div></div>
        <div><div className="l">Open positions</div><div className="v">{positions ? open.length : '—'}</div><div className="d">{pmWallet ? 'on the watched wallet' : 'add a wallet below'}</div></div>
      </section>

      <div className="row">
        <section className="card">
          <div className="card-h"><h2>Polymarket positions</h2><span className="meta">{pmWallet ? <span className="num">{pmWallet.slice(0, 6)}…{pmWallet.slice(-4)}</span> : 'No wallet added'}</span></div>
          <div className="card-b" style={{ paddingBottom: 6 }}>
            <form onSubmit={e => { e.preventDefault(); watch(pmInput); }} style={{ display: 'flex', gap: 8 }}>
              <input value={pmInput} onChange={e => setPmInput(e.target.value)} placeholder="Your Polymarket wallet address (0x…)" aria-label="Polymarket wallet address"
                style={{ flex: 1, height: 32, background: 'var(--ground)', border: '1px solid var(--control)', borderRadius: 6, padding: '0 10px', color: 'var(--text)' }} />
              <button className="btn">{pmWallet ? 'Change' : 'Add'}</button>
            </form>
            <p className="note" style={{ marginTop: 6 }}>Read-only. Find it under your Polymarket profile. Saved on this device only.</p>
          </div>
          {pmWallet && !positions ? <Skeleton rows={5} /> : open.length > 0 && (
            <table>
              <thead><tr><th>Market</th><th>Side</th><th className="r hide-sm">Shares</th><th className="r hide-md">Avg</th><th className="r hide-sm">Now</th><th className="r">Value</th><th className="r">P&amp;L</th></tr></thead>
              <tbody>
                {open.sort((a, b) => b.currentValue - a.currentValue).map((p, i) => (
                  <tr key={i} className="link" onClick={() => window.open(`https://polymarket.com/event/${p.eventSlug ?? p.slug}`, '_blank')}>
                    <td style={{ whiteSpace: 'normal' }}><div className="qcell">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.icon ? <img src={p.icon} alt="" /> : <span className="ph" />}<span style={{ maxWidth: 340 }}>{p.title}</span></div></td>
                    <td><span className={p.outcome.toLowerCase() === 'no' ? 'side-no' : 'side-yes'}>{p.outcome}</span></td>
                    <td className="r num hide-sm">{Math.round(p.size).toLocaleString()}</td>
                    <td className="r num hide-md">{cents(p.avgPrice)}</td>
                    <td className="r num hide-sm">{(p.curPrice * 100).toFixed(1)}¢</td>
                    <td className="r num">{usd(p.currentValue, 2)}</td>
                    <td className={`r num ${p.cashPnl >= 0 ? 'pos' : 'neg'}`}>{p.cashPnl >= 0 ? '+' : '−'}{usd(Math.abs(p.cashPnl), 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {pmWallet && positions && open.length === 0 && <p className="empty">No open positions on this wallet.</p>}
        </section>

        <aside className="stack">
          <Card title="Wallet" meta={address ? <button className="num" onClick={() => { navigator.clipboard.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : `${address.slice(0, 4)}…${address.slice(-4)}`}</button> : undefined}>
            {!address ? <p className="muted">{authenticated ? 'No Solana wallet linked to this account yet.' : 'Sign in to see your SOL and USDC.'}</p> : (
              <dl className="kv">
                <dt>USDC</dt><dd className="num">{usdc == null ? '…' : usd(usdc, 2)}</dd>
                <dt>SOL</dt><dd className="num">{sol == null ? '…' : <>{sol.toFixed(4)}{solPrice ? <span className="faint"> · {usd(sol * solPrice, 2)}</span> : null}</>}</dd>
                <dt>Total</dt><dd className="num">{usdc == null ? '…' : usd(cash, 2)}</dd>
              </dl>
            )}
            {address && <a className="btn wide" style={{ marginTop: 12 }} href={`https://solscan.io/account/${address}`} target="_blank" rel="noreferrer">View on Solscan</a>}
          </Card>
          <Card title="Kalshi positions">
            <p className="muted">Kalshi markets on Solana are held as tokens in your wallet. Positions bought through DFlow show here once in-app trading is switched on.</p>
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}
