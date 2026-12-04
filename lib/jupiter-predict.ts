/**
 * Jupiter Prediction Market API (beta), called from the BROWSER on purpose:
 * Jupiter rejects buy orders from US, South Korea and Australia IPs, and that check
 * must see the trader's own IP, not our US-hosted server.
 * Polymarket markets are tradable (marketId "POLY-<polymarket id>"); Kalshi buys are disabled on Jupiter.
 * Docs: https://developers.jup.ag/docs/prediction
 */
const BASE = 'https://api.jup.ag/prediction/v1';
const KEY = process.env.NEXT_PUBLIC_JUPITER_API_KEY;
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const MIN_ORDER_USD = 5;

export class JupError extends Error {
  constructor(message: string, public code?: string, public status?: number) { super(message); }
}

async function jup<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(KEY ? { 'x-api-key': KEY } : {}), ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { error: text }; }
  if (!res.ok) {
    const raw = String(body.code ?? body.error ?? body.message ?? `HTTP ${res.status}`);
    throw new JupError(friendly(raw), raw, res.status);
  }
  return body as T;
}

/** Plain-English versions of Jupiter's error codes. */
function friendly(raw: string): string {
  if (/unsupported_region/i.test(raw)) return "Trading through Jupiter isn't available in your region (US, South Korea, Australia).";
  if (/kalshi_buys_disabled/i.test(raw)) return 'New Kalshi trades are not available through Jupiter.';
  if (/minimum order/i.test(raw)) return `The minimum order is $${MIN_ORDER_USD}.`;
  if (/insufficient|balance/i.test(raw)) return 'Not enough USDC in your wallet for this order.';
  return raw;
}

export interface JupMarket {
  marketId: string;
  status: 'open' | 'closed' | 'cancelled';
  result: null | 'yes' | 'no';
  title?: string;
  closeTime: number;
  pricing?: { buyYesPriceUsd: number | null; buyNoPriceUsd: number | null; sellYesPriceUsd: number | null; sellNoPriceUsd: number | null };
}

export interface JupPosition {
  pubkey: string;
  marketId: string;
  isYes: boolean;
  contractsDecimal?: string;
  contracts: string;
  avgPriceUsd: string;
  totalCostUsd: string;
  valueUsd: string | null;
  sellPriceUsd: string | null;
  pnlUsd: string | null;
  pnlUsdPercent: number | null;
  payoutUsd: string;
  claimable: boolean;
  claimed: boolean;
  openOrders: number;
}

export interface JupOrderTx {
  transaction: string;                     // base64, unsigned
  execution?: { context?: unknown };
  jupiterSwapRequestId?: string;
  order?: { orderPubkey?: string; positionPubkey?: string; contractsDecimal?: string };
}

export const micro = (v: string | number | null | undefined) => (v == null ? null : Number(v) / 1e6);

export const getMarket = (marketId: string) => jup<JupMarket>(`/markets/${encodeURIComponent(marketId)}`);
export const tradingActive = () => jup<{ trading_active: boolean }>('/trading-status').then(d => d.trading_active).catch(() => true);

export function buildBuy(p: { owner: string; marketId: string; isYes: boolean; usd: number }) {
  return jup<JupOrderTx>('/orders', {
    method: 'POST',
    body: JSON.stringify({
      ownerPubkey: p.owner, marketId: p.marketId, isYes: p.isYes, isBuy: true,
      depositAmount: String(Math.round(p.usd * 1e6)), depositMint: USDC_MINT,
    }),
  });
}

export const buildSell = (positionPubkey: string, owner: string) =>
  jup<JupOrderTx>(`/positions/${positionPubkey}`, { method: 'DELETE', body: JSON.stringify({ ownerPubkey: owner }) });

export const buildClaim = (positionPubkey: string, owner: string) =>
  jup<JupOrderTx>(`/positions/${positionPubkey}/claim`, { method: 'POST', body: JSON.stringify({ ownerPubkey: owner }) });

export const execute = (signedTransaction: string, tx: JupOrderTx) =>
  jup<{ status?: string; signature?: string; error?: string }>('/execute', {
    method: 'POST',
    body: JSON.stringify({ signedTransaction, context: tx.execution?.context, requestId: tx.jupiterSwapRequestId }),
  });

export const positions = (owner: string, marketId?: string) =>
  jup<{ data: JupPosition[] }>(`/positions?ownerPubkey=${owner}${marketId ? `&marketId=${encodeURIComponent(marketId)}` : ''}`).then(d => d.data ?? []);

export const orderStatus = (orderPubkey: string) =>
  jup<{ status: string; latestSignature?: string }>(`/orders/status/${orderPubkey}`);
