'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { PublicKey } from '@solana/web3.js';
import { getAssociatedTokenAddressSync } from '@solana/spl-token';
import type { MarketAccount, SwapDirection } from '@pm-amm/sdk';
import AppShell from '@/app/components/AppShell';
import { TitleRow, Card, Skeleton } from '@/app/components/terminal/ui';
import { useBurnerWallet } from '@/lib/pmamm/useBurnerWallet';
import { quoteSwap, minOutput, marketState } from '@/lib/pmamm/helpers';
import type { CradaPmMarket } from '@/lib/pmamm/server';

const PROGRAM = 'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y';
const pc = (p: number | null | undefined, dp = 1) => (p == null ? '—' : `${(p * 100).toFixed(dp)}%`);
const usdc = (n: number | null | undefined, dp = 2) => (n == null ? '—' : `${n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })}`);
const scan = (kind: 'account' | 'tx', id: string) => `https://solscan.io/${kind}/${id}?cluster=devnet`;
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

function endsIn(endTs: number, now: number) {
  const s = endTs - now;
  if (s <= 0) return 'ended';
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

interface Holding { yes: number; no: number }

export default function PmAmmPage() {
  const { client, publicKey, balances, status, error, refresh: refreshWallet } = useBurnerWallet({ storageKey: 'crada-pmamm-burner' });
  const [markets, setMarkets] = useState<CradaPmMarket[] | null>(null);
  const [builder, setBuilder] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [holdings, setHoldings] = useState<Record<string, Holding>>({});
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  const load = useCallback(() => {
    fetch('/api/pmamm/markets').then(r => r.json()).then(d => {
      setMarkets(d.markets ?? []);
      setBuilder(d.builder ?? null);
      setSel(s => s ?? d.markets?.find((m: CradaPmMarket) => !m.resolved)?.address ?? d.markets?.[0]?.address ?? null);
    }).catch(() => setMarkets([]));
  }, []);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 20_000); return () => clearInterval(t); }, [load]);
  useEffect(() => { const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000); return () => clearInterval(t); }, []);

  // YES/NO balances for every market in one RPC call
  const loadHoldings = useCallback(async () => {
    if (!client || !publicKey || !markets?.length) return;
    const atas = markets.flatMap(m => {
      const pda = new PublicKey(m.address);
      return [getAssociatedTokenAddressSync(client.yesMint(pda), publicKey), getAssociatedTokenAddressSync(client.noMint(pda), publicKey)];
    });
    const res = await client.connection.getMultipleParsedAccounts(atas).catch(() => null);
    if (!res) return;
    const amt = (i: number) => {
      const d = res.value[i]?.data as { parsed?: { info?: { tokenAmount?: { uiAmount?: number } } } } | undefined;
      return d?.parsed?.info?.tokenAmount?.uiAmount ?? 0;
    };
    const h: Record<string, Holding> = {};
    markets.forEach((m, i) => { h[m.address] = { yes: amt(i * 2), no: amt(i * 2 + 1) }; });
    setHoldings(h);
  }, [client, publicKey, markets]);
  useEffect(() => { const t = setTimeout(loadHoldings, 0); return () => clearTimeout(t); }, [loadHoldings]);

  // the faucet's SOL is often drained: Crada covers network fees for test wallets
  const pk = publicKey?.toBase58();
  const needsGas = !!pk && balances != null && balances.sol < 0.003;
  useEffect(() => {
    if (!needsGas || !pk) return;
    fetch('/api/pmamm/gas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ wallet: pk }) })
      .then(r => r.json()).then(d => { if (d.sent) refreshWallet(); }).catch(() => {});
  }, [needsGas, pk, refreshWallet]);

  const live = (markets ?? []).filter(m => !m.resolved && m.endTs > now);
  const ended = (markets ?? []).filter(m => m.resolved || m.endTs <= now);
  const current = markets?.find(m => m.address === sel) ?? null;
  const best = [...live].filter(m => m.edge != null).sort((a, b) => Math.abs(b.edge!) - Math.abs(a.edge!))[0];

  const row = (m: CradaPmMarket) => {
    const h = holdings[m.address];
    return (
      <tr key={m.address} className={`link ${m.address === sel ? 'sel' : ''}`} onClick={() => setSel(m.address)} aria-selected={m.address === sel}>
        <td style={{ whiteSpace: 'normal' }}>
          <div style={{ fontWeight: 500 }}>{m.name.split(' · ')[0].replace(/ by .*/, '')}</div>
          <div className="note">{m.hit && !m.resolved ? <span className="side-yes">Level reached · settles YES</span> : m.kalshi ? <>Mirrors Kalshi <span className="num">{m.kalshi.ticker.split('-')[0]}</span></> : m.mirror ? 'Mirrors a Kalshi market' : 'Crada flash market'}{h && (h.yes > 0 || h.no > 0) ? <> · <span className="ink-accent">you hold {h.yes > 0 ? `${usdc(h.yes)} YES` : `${usdc(h.no)} NO`}</span></> : null}</div>
        </td>
        <td className="r num">{m.resolved ? <b className={m.winner === 'yes' ? 'side-yes' : 'side-no'}>{m.winner?.toUpperCase()}</b> : pc(m.price)}</td>
        <td className="r num hide-sm" style={{ color: '#b9a0ff' }}>{pc(m.fair)}</td>
        <td className="r num hide-md">{m.kalshi?.mid != null ? pc(m.kalshi.mid) : <span className="faint">—</span>}</td>
        <td className="r num hide-sm">{m.edge == null || Math.abs(m.edge) < 0.005 ? <span className="faint">—</span> : <span className={m.edge > 0 ? 'side-yes' : 'side-no'}>{m.edge > 0 ? 'YES' : 'NO'} +{(Math.abs(m.edge) * 100).toFixed(1)}</span>}</td>
        <td className="r num">{m.resolved ? 'settled' : endsIn(m.endTs, now)}</td>
      </tr>
    );
  };

  return (
    <AppShell active="pm-AMM" crumb={<><b>pm-AMM</b> <span className="faint">· Solana devnet</span></>}>
      <TitleRow
        title="Crada markets on pm-AMM"
        finding={!markets ? 'Loading Crada’s markets…' : <>
          <b>{live.length} live markets</b>, opened at Crada&apos;s fair price and trading on PREDICT&apos;s pm-AMM.
          {best?.edge != null && Math.abs(best.edge) >= 0.005 ? <> Biggest gap right now: <b>{best.name.split(' · ')[0]}</b>, {best.edge > 0 ? 'YES' : 'NO'} is {(Math.abs(best.edge) * 100).toFixed(1)} points cheap.</> : null}
        </>}
        right={<span className="note" style={{ border: '1px solid var(--control)', borderRadius: 999, padding: '4px 10px' }}>Devnet · test money</span>}
      />

      <section className="card kpis" style={{ marginTop: 20 }} aria-label="Your test wallet">
        <div><div className="l">Your test wallet</div><div className="v num" style={{ fontSize: 20 }}>{publicKey ? <a href={scan('account', publicKey.toBase58())} target="_blank" rel="noreferrer">{short(publicKey.toBase58())}</a> : '…'}</div><div className="d">created in this browser</div></div>
        <div><div className="l">Test USDC</div><div className="v num">{status === 'funding' ? '…' : usdc(balances?.usdc)}</div><div className="d">{status === 'error' ? (error ?? 'faucet unavailable') : 'from the pm-AMM faucet'}</div></div>
        <div><div className="l">Live markets</div><div className="v num">{markets ? live.length : '—'}</div><div className="d">{ended.length} settled</div></div>
        <div><div className="l">Settles on</div><div className="v" style={{ fontSize: 20 }}>CoinGecko</div><div className="d">proof written on-chain</div></div>
      </section>

      <div className="row">
        <section className="card">
          <div className="card-h"><h2>Markets</h2><span className="meta">pool price vs Crada fair value</span></div>
          {!markets ? <Skeleton rows={7} /> : markets.length === 0 ? <p className="empty">No markets yet. Crada opens new ones every hour.</p> : (
            <table>
              <thead><tr><th>Market</th><th className="r">Pool</th><th className="r hide-sm">Crada fair</th><th className="r hide-md">Kalshi</th><th className="r hide-sm">Gap</th><th className="r">Ends</th></tr></thead>
              <tbody>
                {live.map(row)}
                {ended.length > 0 && <tr><td colSpan={6} className="note" style={{ paddingTop: 14 }}>Settled and ended</td></tr>}
                {ended.map(row)}
              </tbody>
            </table>
          )}
        </section>

        <div className="stack">
          {current && <TradeCard key={current.address} m={current} client={client} ready={status === 'ready' || status === 'error'} holding={holdings[current.address]} now={now}
            onDone={() => { refreshWallet(); loadHoldings(); load(); }} />}
          <Card title="How it works">
            <ol style={{ display: 'grid', gap: 10, paddingLeft: 18, listStyle: 'decimal' }}>
              <li><b>Crada opens the market at its fair price.</b> Bitcoin, Ether and Solana markets are priced from CoinGecko prices and volatility, the same model as Crada Edge.</li>
              <li><b>pm-AMM makes the market.</b> Paradigm&apos;s prediction-market AMM, deployed on Solana by PREDICT, keeps liquidity deepest near 50% and thins it out as expiry nears.</li>
              <li><b>Crada settles it.</b> At expiry Crada reads the CoinGecko price and settles on-chain, with the price written into the same transaction as proof.</li>
            </ol>
            <p className="note" style={{ marginTop: 12 }}>
              Program <a href={scan('account', PROGRAM)} target="_blank" rel="noreferrer" className="num" style={{ textDecoration: 'underline' }}>{short(PROGRAM)}</a>
              {builder ? <> · market maker <a href={scan('account', builder)} target="_blank" rel="noreferrer" className="num" style={{ textDecoration: 'underline' }}>{short(builder)}</a></> : null}
              {' '}· <a href="https://predict-pm-amm.dev" target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>About pm-AMM</a>
            </p>
          </Card>
        </div>
      </div>
      <p className="note" style={{ marginTop: 16 }}>Devnet only: balances are test tokens with no value. Prices: CoinGecko API, Kalshi.</p>
    </AppShell>
  );
}

function TradeCard({ m, client, ready, holding, now, onDone }: {
  m: CradaPmMarket; client: ReturnType<typeof useBurnerWallet>['client']; ready: boolean; holding?: Holding; now: number; onDone: () => void;
}) {
  const [side, setSide] = useState<'yes' | 'no'>(m.edge != null && m.edge < 0 ? 'no' : 'yes');
  const [amount, setAmount] = useState('25');
  const [acct, setAcct] = useState<MarketAccount | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string; tx?: string } | null>(null);
  const [proof, setProof] = useState<string | null>(null);
  const pda = useMemo(() => new PublicKey(m.address), [m.address]);

  // fresh on-chain state for exact quotes
  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    const get = () => client.fetchMarket(pda).then(a => { if (!cancelled) setAcct(a); }).catch(() => {});
    get();
    const t = setInterval(get, 15_000);
    return () => { cancelled = true; clearInterval(t); };
  }, [client, pda]);

  // settled: link the settlement transaction (its memo holds the CoinGecko price)
  useEffect(() => {
    if (!client || !m.resolved) return;
    client.connection.getSignaturesForAddress(pda, { limit: 5 }).then(sigs => {
      const memo = sigs.find(s => s.memo?.includes('Crada settlement'));
      setProof(memo?.signature ?? sigs[0]?.signature ?? null);
    }).catch(() => {});
  }, [client, m.resolved, pda]);

  const live = !m.resolved && m.endTs > now;
  const raw = Math.round((Number(amount) || 0) * 1e6);
  const dir: SwapDirection = side === 'yes' ? 'usdcToYes' : 'usdcToNo';
  let quote: ReturnType<typeof quoteSwap> | null = null;
  try { quote = acct && live && raw > 0 ? quoteSwap(acct, dir, raw) : null; } catch { quote = null; }
  const poolPrice = acct ? marketState(acct).price : m.price;
  const sidePrice = side === 'yes' ? poolPrice : 1 - poolPrice;
  const fairSide = m.fair == null ? null : side === 'yes' ? m.fair : 1 - m.fair;

  const run = async (label: string, fn: () => Promise<string>, ok: string) => {
    setBusy(label); setMsg(null);
    try {
      const tx = await fn();
      setMsg({ kind: 'ok', text: ok, tx });
      onDone();
      client?.fetchMarket(pda).then(setAcct).catch(() => {});
    } catch (e) {
      const t = e instanceof Error ? e.message : String(e);
      setMsg({ kind: 'err', text: /6007|Slippage/i.test(t) ? 'The price moved before your trade landed. Try again.' : /insufficient|0x1\b/i.test(t) ? 'Not enough test USDC.' : t.slice(0, 160) });
    } finally { setBusy(null); }
  };

  const buy = () => client && quote && run('buy', () => client.send.swap(pda, dir, raw, minOutput(quote!)), `Bought ${(quote!.out / 1e6).toFixed(2)} ${side.toUpperCase()}.`);
  const sell = (s: 'yes' | 'no') => {
    if (!client || !acct || !holding) return;
    const amt = Math.floor((s === 'yes' ? holding.yes : holding.no) * 1e6);
    const d: SwapDirection = s === 'yes' ? 'yesToUsdc' : 'noToUsdc';
    const q = quoteSwap(acct, d, amt);
    run(`sell-${s}`, () => client.send.swap(pda, d, amt, minOutput(q)), `Sold ${s.toUpperCase()} for ${(q.out / 1e6).toFixed(2)} test USDC.`);
  };
  const winner = m.winner;
  const winning = winner && holding ? (winner === 'yes' ? holding.yes : holding.no) : 0;

  return (
    <Card title={m.name.split(' · ')[0]} meta={<span className="note">{live ? `ends in ${endsIn(m.endTs, now)}` : m.resolved ? `settled ${winner?.toUpperCase()}` : 'awaiting settlement'}</span>}>
      <p className="muted" style={{ marginBottom: 12 }}>{m.rule}</p>
      {m.hit && !m.resolved && <p className="side-yes" style={{ marginBottom: 12, fontWeight: 500 }}>The price has already reached this level, so this market will settle YES at expiry. YES is worth $1.</p>}
      <dl className="kv" style={{ marginBottom: 12 }}>
        <dt>Pool price (YES)</dt><dd className="num">{pc(poolPrice)}</dd>
        <dt>Crada fair (YES)</dt><dd className="num" style={{ color: '#b9a0ff' }}>{pc(m.fair)}</dd>
        {m.kalshi && <><dt>Kalshi</dt><dd className="num">{m.kalshi.mid != null ? pc(m.kalshi.mid) : '—'} <span className="faint">{m.kalshi.ticker}</span></dd></>}
        <dt>Pool liquidity</dt><dd className="num">{usdc(m.liquidity, 0)} test USDC</dd>
      </dl>

      {live && (
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {(['yes', 'no'] as const).map(s => (
              <button key={s} className={`btn ${side === s ? 'primary' : ''}`} aria-pressed={side === s} onClick={() => setSide(s)}>
                Buy {s.toUpperCase()} <span className="num" style={{ marginLeft: 6 }}>{pc(s === 'yes' ? poolPrice : 1 - poolPrice)}</span>
              </button>
            ))}
          </div>
          <label style={{ display: 'grid', gap: 6 }}>
            <span className="note">Amount (test USDC)</span>
            <input className="num" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
              style={{ height: 36, background: 'var(--ground)', border: '1px solid var(--control)', borderRadius: 6, padding: '0 10px', color: 'var(--text)' }} />
          </label>
          <dl className="kv">
            <dt>You get</dt><dd className="num">{quote ? `${(quote.out / 1e6).toFixed(2)} ${side.toUpperCase()}` : '—'}</dd>
            <dt>Average price</dt><dd className="num">{quote && quote.out > 0 ? pc(raw / quote.out) : '—'}</dd>
            <dt>Fee (2%)</dt><dd className="num">{quote ? (quote.fee / 1e6).toFixed(2) : '—'}</dd>
          </dl>
          {fairSide != null && <p className="note">{fairSide > sidePrice + 0.005 ? <>Crada thinks {side.toUpperCase()} is worth <b>{pc(fairSide)}</b>, more than the pool price.</> : fairSide < sidePrice - 0.005 ? <>Crada thinks {side.toUpperCase()} is worth only <b>{pc(fairSide)}</b>, less than the pool price.</> : <>The pool is priced right at Crada&apos;s fair value.</>}</p>}
          <button className="btn wide primary" disabled={!ready || !client || !quote || !!busy} onClick={buy}>
            {!ready ? 'Setting up your test wallet…' : busy === 'buy' ? 'Buying…' : `Buy ${side.toUpperCase()} for ${Number(amount) || 0} test USDC`}
          </button>
        </div>
      )}

      {holding && (holding.yes > 0 || holding.no > 0) && (
        <div style={{ marginTop: 14, borderTop: '1px solid var(--rule)', paddingTop: 12, display: 'grid', gap: 8 }}>
          <span className="note">Your position</span>
          {(['yes', 'no'] as const).filter(s => (s === 'yes' ? holding.yes : holding.no) > 0).map(s => (
            <div key={s} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span><b className={s === 'yes' ? 'side-yes' : 'side-no'}>{s.toUpperCase()}</b> <span className="num">{usdc(s === 'yes' ? holding.yes : holding.no)}</span></span>
              {live && <button className="btn" disabled={!!busy} onClick={() => sell(s)}>{busy === `sell-${s}` ? 'Selling…' : 'Sell all'}</button>}
            </div>
          ))}
          {m.resolved && winning > 0 && (
            <button className="btn wide primary" disabled={!!busy} onClick={() => client && run('claim', () => client.send.claimWinnings(pda), `Claimed ${usdc(winning)} test USDC.`)}>
              {busy === 'claim' ? 'Claiming…' : `Claim ${usdc(winning)} test USDC`}
            </button>
          )}
        </div>
      )}

      {m.resolved && proof && <p className="note" style={{ marginTop: 12 }}>Settled by Crada from the CoinGecko price. <a href={scan('tx', proof)} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>See the settlement and its proof</a>.</p>}
      {msg && <p role="status" className={msg.kind === 'ok' ? 'pos' : 'neg'} style={{ marginTop: 12 }}>{msg.text}{msg.tx ? <> <a href={scan('tx', msg.tx)} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>View transaction</a></> : null}</p>}
    </Card>
  );
}
