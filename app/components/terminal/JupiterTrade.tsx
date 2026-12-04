'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useWallets, useSignTransaction } from '@privy-io/react-auth/solana';
import { Card } from '@/app/components/terminal/ui';
import { buildBuy, buildClaim, buildSell, execute, getMarket, micro, MIN_ORDER_USD, orderStatus, positions as getPositions, tradingActive, JupError, USDC_MINT, type JupMarket, type JupOrderTx, type JupPosition } from '@/lib/jupiter-predict';

const b64ToBytes = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const bytesToB64 = (u8: Uint8Array) => { let s = ''; u8.forEach(b => { s += String.fromCharCode(b); }); return btoa(s); };
const usd = (n: number | null, dp = 2) => (n == null ? '—' : `$${n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })}`);
const cents = (n: number | null) => (n == null ? '—' : `${(n * 100).toFixed(1)}¢`);
const rpc = (body: object) => fetch('/api/solana', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());

/** Buy, sell and claim a Polymarket market from inside Crada, routed through Jupiter on Solana (real USDC). */
export default function JupiterTrade({ polymarketId }: { polymarketId: string }) {
  const marketId = `POLY-${polymarketId}`;
  const { user, authenticated } = usePrivy();
  const { wallets } = useWallets();
  const { signTransaction } = useSignTransaction();
  const linked = user?.linkedAccounts?.find(a => a.type === 'wallet' && 'chainType' in a && a.chainType === 'solana') as { address?: string } | undefined;
  const wallet = wallets.find(w => w.address === linked?.address) ?? wallets[0] ?? null;
  const owner = wallet?.address ?? null;

  const [market, setMarket] = useState<JupMarket | null | 'missing'>(null);
  const [open, setOpen] = useState(true);
  const [side, setSide] = useState<'yes' | 'no'>('yes');
  const [amount, setAmount] = useState('10');
  const [usdc, setUsdc] = useState<number | null>(null);
  const [held, setHeld] = useState<JupPosition[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string; tx?: string } | null>(null);

  const refresh = useCallback(async () => {
    getMarket(marketId).then(setMarket).catch(() => setMarket('missing'));
    tradingActive().then(setOpen);
    if (!owner) return;
    getPositions(owner, marketId).then(setHeld).catch(() => setHeld([]));
    rpc({ jsonrpc: '2.0', id: 1, method: 'getTokenAccountsByOwner', params: [owner, { mint: USDC_MINT }, { encoding: 'jsonParsed' }] })
      .then(r => setUsdc((r.result?.value ?? []).reduce((t: number, a: { account?: { data?: { parsed?: { info?: { tokenAmount?: { uiAmount?: number } } } } } }) => t + (a.account?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0), 0)))
      .catch(() => setUsdc(null));
  }, [marketId, owner]);

  useEffect(() => { refresh(); const t = setInterval(refresh, 20_000); return () => clearInterval(t); }, [refresh]);

  /** Sign Jupiter's unsigned transaction with the user's wallet and submit it through Jupiter. */
  const signAndRun = async (label: string, build: () => Promise<JupOrderTx>, done: string) => {
    if (!wallet || !owner) return;
    setBusy(label); setMsg(null);
    try {
      const tx = await build();
      const { signedTransaction } = await signTransaction({ transaction: b64ToBytes(tx.transaction), wallet });
      const res = await execute(bytesToB64(signedTransaction), tx);
      if (res.error) throw new JupError(res.error);
      const orderPk = tx.order?.orderPubkey;
      if (orderPk) {
        // the keeper fills the order a few seconds later
        for (let i = 0; i < 8; i++) {
          await new Promise(r => setTimeout(r, 2500));
          const st = await orderStatus(orderPk).catch(() => null);
          if (st?.status === 'filled' || st?.status === 'failed') {
            if (st.status === 'failed') throw new JupError('The order could not be filled. Nothing was charged except the network fee.');
            break;
          }
        }
      }
      setMsg({ kind: 'ok', text: done, tx: res.signature });
      refresh();
    } catch (e) {
      setMsg({ kind: 'err', text: e instanceof Error ? e.message : 'Something went wrong.' });
    } finally {
      setBusy(null);
    }
  };

  if (market === 'missing') return null; // not listed on Jupiter: the venue link on the page still works
  const m = market;
  const price = m?.pricing ? micro(side === 'yes' ? m.pricing.buyYesPriceUsd : m.pricing.buyNoPriceUsd) : null;
  const amt = Number(amount) || 0;
  const contracts = price ? amt / price : null;
  const tradable = !!m && m.status === 'open' && open;
  const tooSmall = amt < MIN_ORDER_USD;
  const tooBig = usdc != null && amt > usdc;

  return (
    <Card title="Trade on Crada" meta={<span className="note">via Jupiter · Solana · real USDC</span>}>
      {!m ? <p className="muted">Loading…</p> : !tradable ? (
        <p className="muted">{m.status !== 'open' ? `This market is ${m.result ? `settled (${m.result.toUpperCase()})` : m.status}.` : 'Jupiter is not accepting orders right now.'}</p>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          <div className="textsel" role="tablist" aria-label="Side" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {(['yes', 'no'] as const).map(s => {
              const p = micro(s === 'yes' ? m.pricing?.buyYesPriceUsd : m.pricing?.buyNoPriceUsd);
              return (
                <button key={s} role="tab" aria-selected={side === s} className={`btn ${side === s ? 'primary' : ''}`} onClick={() => setSide(s)}>
                  Buy {s.toUpperCase()} <span className="num" style={{ marginLeft: 6 }}>{cents(p)}</span>
                </button>
              );
            })}
          </div>
          <label style={{ display: 'grid', gap: 6 }}>
            <span className="note">Amount (USDC)</span>
            <input className="num" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
              style={{ height: 36, background: 'var(--ground)', border: '1px solid var(--control)', borderRadius: 6, padding: '0 10px', color: 'var(--text)' }} />
          </label>
          <dl className="kv">
            <dt>Contracts</dt><dd className="num">{contracts ? contracts.toFixed(2) : '—'}</dd>
            <dt>Pays if {side.toUpperCase()} wins</dt><dd className="num">{contracts ? usd(contracts) : '—'}</dd>
            <dt>Wallet USDC</dt><dd className="num">{!authenticated ? '—' : usdc == null ? '…' : usd(usdc)}</dd>
          </dl>
          <button className="btn wide primary" disabled={!owner || !!busy || tooSmall || tooBig}
            onClick={() => signAndRun('buy', () => buildBuy({ owner: owner!, marketId, isYes: side === 'yes', usd: amt }), `Bought ${side.toUpperCase()} for ${usd(amt)}.`)}>
            {busy === 'buy' ? 'Placing order…' : !owner ? 'Connect a Solana wallet' : tooSmall ? `Minimum $${MIN_ORDER_USD}` : tooBig ? 'Not enough USDC' : `Buy ${side.toUpperCase()} for ${usd(amt)}`}
          </button>
          <p className="note">Fees are charged by Jupiter on fills (about 1–2% near 50¢, less at the extremes). Not available from US, South Korea or Australia.</p>
        </div>
      )}

      {held.length > 0 && (
        <div style={{ marginTop: 16, borderTop: '1px solid var(--rule)', paddingTop: 12, display: 'grid', gap: 10 }}>
          <span className="note">Your position</span>
          {held.map(p => (
            <div key={p.pubkey} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 12px', alignItems: 'center' }}>
              <span><b className={p.isYes ? 'side-yes' : 'side-no'}>{p.isYes ? 'YES' : 'NO'}</b> <span className="num">{Number(p.contractsDecimal ?? Number(p.contracts) / 1e6).toFixed(2)}</span> contracts</span>
              {p.claimable && !p.claimed ? (
                <button className="btn primary" disabled={!!busy} onClick={() => signAndRun('claim', () => buildClaim(p.pubkey, owner!), `Claimed ${usd(micro(p.payoutUsd))}.`)}>{busy === 'claim' ? 'Claiming…' : `Claim ${usd(micro(p.payoutUsd))}`}</button>
              ) : !p.claimed ? (
                <button className="btn" disabled={!!busy || !tradable} onClick={() => signAndRun('sell', () => buildSell(p.pubkey, owner!), 'Position sold.')}>{busy === 'sell' ? 'Selling…' : 'Sell all'}</button>
              ) : <span className="note">Claimed</span>}
              <span className="note">Cost {usd(micro(p.totalCostUsd))} · value {usd(micro(p.valueUsd))}</span>
              <span className={`num ${Number(p.pnlUsd ?? 0) >= 0 ? 'pos' : 'neg'}`} style={{ textAlign: 'right' }}>{p.pnlUsd == null ? '' : `${Number(p.pnlUsd) >= 0 ? '+' : '−'}${usd(Math.abs(micro(p.pnlUsd)!))}`}</span>
            </div>
          ))}
        </div>
      )}

      {msg && (
        <p role="status" className={msg.kind === 'ok' ? 'pos' : 'neg'} style={{ marginTop: 12 }}>
          {msg.text}{msg.tx ? <> <a href={`https://solscan.io/tx/${msg.tx}`} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>View transaction</a></> : null}
        </p>
      )}
    </Card>
  );
}
