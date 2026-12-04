'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useWallets, useSignAndSendTransaction } from '@privy-io/react-auth/solana';
import {
  Connection,
  PublicKey,
  Transaction,
  SystemProgram,
} from '@solana/web3.js';
import {
  getAssociatedTokenAddressSync,
  createTransferCheckedInstruction,
  createAssociatedTokenAccountInstruction,
} from '@solana/spl-token';
import bs58 from 'bs58';

type Currency = 'SOL' | 'USDC';

interface Quote {
  plan: string;
  tier: string;
  billing: string;
  usd: number;
  durationDays: number;
  treasury: string;
  usdcMint: string;
  solPriceUsd: number;
  sol: { lamports: number; amount: number };
  usdc: { baseUnits: number; amount: number };
}

interface Props {
  planId: string; // e.g. 'pro-monthly'
  userId: string;
  email?: string;
  onClose: () => void;
  onSuccess: (plan: string) => void;
}

const USDC_DECIMALS = 6;
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
// SOL buffer a self-paying wallet needs for the network fee (+ possible ATA rent).
// Embedded wallets with sponsorship enabled don't need this.
const GAS_BUFFER_SOL = 0.003;
// Gas sponsorship only works once a Solana fee payer is configured in the Privy
// dashboard. Gate it behind an env flag so we don't promise free gas prematurely.
const SPONSOR_ENABLED = process.env.NEXT_PUBLIC_SPONSOR_GAS === 'true';

function rpcUrl() {
  if (process.env.NEXT_PUBLIC_SOLANA_RPC_URL) return process.env.NEXT_PUBLIC_SOLANA_RPC_URL;
  // Fall back to the in-app RPC proxy (POSTs JSON-RPC straight through).
  return `${window.location.origin}/api/solana`;
}

export default function SolanaCheckoutModal({ planId, userId, email, onClose, onSuccess }: Props) {
  const { wallets } = useWallets();
  const solWallet = wallets[0] ?? null;
  const { signAndSendTransaction } = useSignAndSendTransaction();

  const walletName = (solWallet?.standardWallet?.name ?? '').toLowerCase();
  const isEmbedded = walletName.includes('privy') || walletName.includes('embedded');
  // Embedded (email signup) wallets get gas sponsored so they can pay with USDC alone.
  const sponsorGas = isEmbedded && SPONSOR_ENABLED;

  const [quote, setQuote] = useState<Quote | null>(null);
  const [currency, setCurrency] = useState<Currency>('SOL');
  const [status, setStatus] = useState<'idle' | 'building' | 'signing' | 'verifying' | 'done' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [sig, setSig] = useState<string | null>(null);

  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<number | null>(null);
  const [showFunding, setShowFunding] = useState(false);
  const pickedCurrency = useRef(false);

  // Default email/embedded users to USDC (stablecoin, fundable straight from MoonPay).
  useEffect(() => {
    if (!pickedCurrency.current && solWallet) {
      setCurrency(isEmbedded ? 'USDC' : 'SOL');
    }
  }, [isEmbedded, solWallet]);

  // Pull a fresh quote (live SOL price) and refresh it periodically while open.
  const loadQuote = useCallback(async () => {
    try {
      const res = await fetch(`/api/subscription/solana-quote?plan=${planId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Quote failed');
      setQuote(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load price');
    }
  }, [planId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch-on-mount
    loadQuote();
    const t = setInterval(loadQuote, 30_000);
    return () => clearInterval(t);
  }, [loadQuote]);

  // Fetch the connected wallet's SOL + USDC balances (via the RPC proxy, like the dashboard).
  const loadBalances = useCallback(async () => {
    if (!solWallet) return;
    try {
      const [solRes, usdcRes] = await Promise.all([
        fetch('/api/solana', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getBalance', params: [solWallet.address] }),
        }),
        fetch('/api/solana', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0', id: 2,
            method: 'getTokenAccountsByOwner',
            params: [solWallet.address, { mint: USDC_MINT }, { encoding: 'jsonParsed' }],
          }),
        }),
      ]);
      const [solData, usdcData] = await Promise.all([solRes.json(), usdcRes.json()]);
      setSolBalance((solData.result?.value ?? 0) / 1e9);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const accounts: any[] = usdcData.result?.value ?? [];
      const total = accounts.reduce(
        (sum, acc) => sum + (acc.account?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0),
        0
      );
      setUsdcBalance(total);
    } catch {
      // Leave balances null — we don't block payment on a failed balance read.
    }
  }, [solWallet]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch-on-mount
    loadBalances();
  }, [loadBalances]);

  // While the funding panel is open, poll so the button enables once funds land.
  useEffect(() => {
    if (!showFunding) return;
    const t = setInterval(loadBalances, 6000);
    return () => clearInterval(t);
  }, [showFunding, loadBalances]);

  // How much the wallet needs for the selected currency, including gas (unless sponsored).
  const needSol = (currency === 'SOL' ? (quote?.sol.amount ?? 0) : 0) + (sponsorGas ? 0 : GAS_BUFFER_SOL);
  const needUsdc = currency === 'USDC' ? (quote?.usdc.amount ?? 0) : 0;
  const balancesKnown = solBalance !== null && usdcBalance !== null;
  const insufficient =
    !!quote &&
    balancesKnown &&
    ((solBalance ?? 0) < needSol || (usdcBalance ?? 0) < needUsdc);

  const pay = async () => {
    if (!quote || !solWallet) return;
    setError(null);
    setStatus('building');
    try {
      const connection = new Connection(rpcUrl(), 'confirmed');
      const payer = new PublicKey(solWallet.address);
      const treasury = new PublicKey(quote.treasury);
      const tx = new Transaction();

      if (currency === 'SOL') {
        tx.add(
          SystemProgram.transfer({
            fromPubkey: payer,
            toPubkey: treasury,
            lamports: quote.sol.lamports,
          })
        );
      } else {
        const mint = new PublicKey(quote.usdcMint);
        const payerAta = getAssociatedTokenAddressSync(mint, payer);
        const treasuryAta = getAssociatedTokenAddressSync(mint, treasury);
        // Create the treasury's USDC account if it doesn't exist yet (payer funds rent).
        const treasuryAtaInfo = await connection.getAccountInfo(treasuryAta);
        if (!treasuryAtaInfo) {
          tx.add(createAssociatedTokenAccountInstruction(payer, treasuryAta, treasury, mint));
        }
        tx.add(
          createTransferCheckedInstruction(
            payerAta,
            mint,
            treasuryAta,
            payer,
            quote.usdc.baseUnits,
            USDC_DECIMALS
          )
        );
      }

      const { blockhash } = await connection.getLatestBlockhash('confirmed');
      tx.recentBlockhash = blockhash;
      tx.feePayer = payer; // Privy swaps in its sponsor as fee payer when sponsor: true

      const serialized = tx.serialize({ requireAllSignatures: false, verifySignatures: false });

      setStatus('signing');
      const { signature } = await signAndSendTransaction({
        transaction: Uint8Array.from(serialized),
        wallet: solWallet,
        options: { sponsor: sponsorGas },
      });
      const sigStr = bs58.encode(signature);
      setSig(sigStr);

      setStatus('verifying');
      const verifyRes = await fetch('/api/subscription/solana-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signature: sigStr, userId, plan: planId, currency, email }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(verifyData.error ?? 'Verification failed');

      setStatus('done');
      setTimeout(() => onSuccess(verifyData.plan), 1800);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment failed');
      setStatus('error');
    }
  };

  const busy = status === 'building' || status === 'signing' || status === 'verifying';
  const amountLabel =
    quote && (currency === 'SOL' ? `${quote.sol.amount.toFixed(4)} SOL` : `${quote.usdc.amount.toFixed(2)} USDC`);
  const moonpayCurrency = currency === 'USDC' ? 'usdc_sol' : 'sol';
  const moonpayUrl =
    solWallet &&
    `https://buy-sandbox.moonpay.com?apiKey=${process.env.NEXT_PUBLIC_MOONPAY_API_KEY}` +
      `&currencyCode=${moonpayCurrency}&walletAddress=${solWallet.address}&colorCode=%237c3aed&theme=dark`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center px-4"
      style={{ background: 'rgba(0,0,0,0.82)', backdropFilter: 'blur(8px)' }}
    >
      <div
        className="w-full max-w-sm rounded-2xl p-7"
        style={{ background: '#0d0d0f', border: '1px solid rgba(124,58,237,0.35)' }}
      >
        {status === 'done' ? (
          <div className="text-center py-4">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-5"
              style={{ background: 'rgba(77,224,130,0.15)', border: '1px solid rgba(77,224,130,0.3)' }}
            >
              <svg className="w-7 h-7" style={{ color: '#4de082' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="text-white font-bold text-lg mb-1">Paid on-chain.</p>
            <p className="text-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>
              Your {quote?.tier} plan is active. Redirecting…
            </p>
          </div>
        ) : showFunding ? (
          <>
            <div className="flex items-center justify-between mb-4">
              <button
                onClick={() => setShowFunding(false)}
                className="text-xs font-semibold flex items-center gap-1"
                style={{ color: 'rgba(196,181,253,0.85)' }}
              >
                ← Back
              </button>
              <button onClick={onClose} className="text-white/40 hover:text-white text-xl leading-none">×</button>
            </div>
            <h3 className="text-base font-bold text-white mb-1">Add {currency} to your wallet</h3>
            <p className="text-[11px] mb-4" style={{ color: 'rgba(255,255,255,0.4)' }}>
              Buy {currency} with a card. It lands in your embedded wallet, then you can pay.
            </p>
            {moonpayUrl && (
              <iframe
                title="MoonPay"
                src={moonpayUrl}
                allow="accelerometer; autoplay; camera; gyroscope; payment"
                className="w-full rounded-xl mb-4"
                style={{ height: 380, border: '1px solid rgba(255,255,255,0.08)' }}
              />
            )}
            <button
              onClick={loadBalances}
              className="w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest"
              style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.7)' }}
            >
              I&apos;ve added funds — refresh
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-lg font-bold text-white capitalize">Pay with Solana</h3>
              {!busy && (
                <button onClick={onClose} className="text-white/40 hover:text-white text-xl leading-none">
                  ×
                </button>
              )}
            </div>
            <p className="text-xs mb-5" style={{ color: 'rgba(255,255,255,0.4)' }}>
              {quote ? (
                <>
                  {quote.tier.charAt(0).toUpperCase() + quote.tier.slice(1)} · {quote.billing} ·{' '}
                  ${quote.usd} for {quote.durationDays} days
                </>
              ) : (
                'Loading price…'
              )}
            </p>

            {/* Currency toggle */}
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-xl mb-5"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}
            >
              {(['SOL', 'USDC'] as Currency[]).map((c) => (
                <button
                  key={c}
                  disabled={busy}
                  onClick={() => { pickedCurrency.current = true; setCurrency(c); }}
                  className="py-2 rounded-lg text-xs font-bold uppercase tracking-widest transition-all"
                  style={currency === c ? { background: '#7C3AED', color: 'white' } : { color: 'rgba(255,255,255,0.45)' }}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Amount */}
            <div
              className="rounded-xl px-4 py-4 mb-3 flex items-baseline justify-between"
              style={{ background: 'rgba(124,58,237,0.10)', border: '1px solid rgba(124,58,237,0.25)' }}
            >
              <span className="text-xs uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.4)' }}>
                You pay
              </span>
              <span className="text-2xl font-bold text-white">{amountLabel ?? '—'}</span>
            </div>

            {/* Balance + rate line */}
            <div className="flex items-center justify-between text-[11px] mb-4 px-1">
              <span style={{ color: 'rgba(255,255,255,0.3)' }}>
                {currency === 'SOL' && quote ? `SOL ≈ $${quote.solPriceUsd.toFixed(2)}` : sponsorGas ? 'Gas-free' : ' '}
              </span>
              {balancesKnown && (
                <span style={{ color: insufficient ? '#fb923c' : 'rgba(255,255,255,0.4)' }}>
                  Balance: {currency === 'SOL' ? `${(solBalance ?? 0).toFixed(4)} SOL` : `${(usdcBalance ?? 0).toFixed(2)} USDC`}
                </span>
              )}
            </div>

            {!solWallet && (
              <p className="text-xs mb-4 text-center" style={{ color: '#fb923c' }}>
                Connect a Solana wallet to continue.
              </p>
            )}

            {error && (
              <p className="text-xs mb-4 text-center" style={{ color: '#fb7185' }}>
                {error}
              </p>
            )}

            {insufficient ? (
              <>
                <p className="text-[11px] mb-2 text-center" style={{ color: '#fb923c' }}>
                  Not enough {currency}
                  {!sponsorGas && currency === 'USDC' ? ' or SOL for gas' : ''} to pay.
                </p>
                <button
                  onClick={() => setShowFunding(true)}
                  disabled={!solWallet}
                  className="w-full py-3 rounded-xl text-sm font-bold uppercase tracking-widest transition-all"
                  style={{ background: '#7C3AED', color: 'white' }}
                >
                  Add funds
                </button>
              </>
            ) : (
              <button
                onClick={pay}
                disabled={!quote || !solWallet || busy}
                className="w-full py-3 rounded-xl text-sm font-bold uppercase tracking-widest transition-all"
                style={{
                  background: !quote || !solWallet || busy ? 'rgba(124,58,237,0.4)' : '#7C3AED',
                  color: 'white',
                  cursor: !quote || !solWallet || busy ? 'default' : 'pointer',
                }}
              >
                {status === 'building' && 'Building…'}
                {status === 'signing' && 'Confirm in wallet…'}
                {status === 'verifying' && 'Verifying on-chain…'}
                {(status === 'idle' || status === 'error') && `Pay ${amountLabel ?? ''}`}
              </button>
            )}

            {sig && (
              <a
                href={`https://solscan.io/tx/${sig}`}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-center text-[11px] mt-3 underline"
                style={{ color: 'rgba(124,58,237,0.9)' }}
              >
                View transaction
              </a>
            )}

            <p className="text-[10px] mt-4 text-center" style={{ color: 'rgba(255,255,255,0.25)' }}>
              {sponsorGas
                ? "Gas sponsored by Crada. Paid on-chain to Crada's treasury."
                : "Paid directly on Solana to Crada's treasury. No card, no middleman."}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
