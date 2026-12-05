/**
 * Crada × pm-AMM, server side (Node runtime only).
 * - listCradaMarkets(): every pm-AMM market Crada created, priced and compared with Crada's fair value
 * - runKeeper(): settles expired markets from CoinGecko prices (with the evidence in an on-chain memo)
 *   and opens new ones: mirrors of the Kalshi crypto markets Edge prices, plus short "flash" markets.
 * Network: PMAMM_CLUSTER (devnet by default). The builder key (PMAMM_BUILDER_SECRET) never leaves the server.
 */
import { Connection, Keypair, PublicKey, TransactionInstruction } from '@solana/web3.js';
import { AnchorProvider } from '@anchor-lang/core';
import { getAssociatedTokenAddressSync } from '@solana/spl-token';
import { PmAmmClient, type MarketAccount } from '@pm-amm/sdk';
import bs58 from 'bs58';
import { getEdgeData } from '@/lib/edge-data';
import { fairValue, type Asset, type EdgeMarket } from '@/lib/edge';
import { getRange } from '@/lib/coingecko';
import { marketState } from './helpers';
import { keypairWallet } from './burner';
import { COINGECKO_ID, parseSpec, ruleText, settles, specName, type PmSpec } from './spec';

export const PROGRAM_ID = new PublicKey('GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y');
const CLUSTERS = {
  devnet: { rpc: 'https://api.devnet.solana.com', usdc: new PublicKey('3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ') },
  mainnet: { rpc: process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com', usdc: new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v') },
} as const;
export const CLUSTER = (process.env.PMAMM_CLUSTER === 'mainnet' ? 'mainnet' : 'devnet') as keyof typeof CLUSTERS;
const NET = CLUSTERS[CLUSTER];
const MEMO_PROGRAM = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const FAUCET = 'https://pm-amm-devnet.vercel.app/api/faucet';

const conn = () => new Connection(process.env.PMAMM_RPC_URL ?? NET.rpc, 'confirmed');

function builder(): Keypair {
  const s = process.env.PMAMM_BUILDER_SECRET;
  if (!s) throw new Error('PMAMM_BUILDER_SECRET missing');
  return Keypair.fromSecretKey(bs58.decode(s));
}
export const builderAddress = () => builder().publicKey;

const readClient = () => PmAmmClient.readOnly(conn(), PROGRAM_ID, NET.usdc);
const signClient = () => PmAmmClient.fromProvider(new AnchorProvider(conn(), keypairWallet(builder()), { commitment: 'confirmed' }), PROGRAM_ID, NET.usdc);

const nameOf = (m: MarketAccount) => Buffer.from((m.name as number[]).filter(b => b !== 0)).toString('utf8');

export interface CradaPmMarket {
  address: string;
  marketId: number;
  name: string;
  spec: PmSpec;
  rule: string;
  startTs: number;
  endTs: number;
  price: number;            // pm-AMM YES price now
  fair: number | null;      // Crada's model P(YES)
  edge: number | null;      // fair - price (positive = YES is cheap on pm-AMM)
  liquidity: number;        // pool value in USDC
  resolved: boolean;
  winner: 'yes' | 'no' | null;
  kalshi: { ticker: string; mid: number | null } | null;   // the Kalshi market this mirrors, if live in Edge data
  mirror: boolean;          // opened to mirror a Kalshi market (vs a short Crada flash market)
  hit: boolean;             // touch market whose price level has already been reached: settles YES at expiry
}

async function builderMarkets(client: PmAmmClient) {
  const me = builderAddress();
  const all = await client.fetchAllMarkets(443);
  return all
    .filter(({ account }) => account.authority.equals(me))
    .map(({ publicKey, account }) => ({ pda: publicKey, m: account, name: nameOf(account), spec: parseSpec(nameOf(account)) }))
    .filter((x): x is typeof x & { spec: PmSpec } => x.spec != null);
}

// strikes match within 0.05% (Kalshi stores some as 94,999.99; names round them)
const near = (x: number | null, y: number | null) => (x == null || y == null ? x === y : Math.abs(x - y) <= Math.max(0.01, Math.abs(y) * 0.0005));
const sameSpec = (a: PmSpec, b: Pick<EdgeMarket, 'asset' | 'kind' | 'lo' | 'hi' | 'k'>) =>
  a.asset === b.asset && a.kind === b.kind && near(a.lo, b.lo) && near(a.hi, b.hi) && near(a.k, b.k);

export async function listCradaMarkets(): Promise<{ markets: CradaPmMarket[]; cluster: string; builder: string }> {
  const [items, edge] = await Promise.all([builderMarkets(readClient()), getEdgeData().catch(() => null)]);
  const now = Date.now() / 1000;
  // touch markets: has the level already been reached since the market opened?
  const touched = new Map<string, boolean>();
  await Promise.all(items.filter(x => x.spec.kind !== 'terminal' && !x.m.resolved).map(async x => {
    try {
      const pts = await getRange(COINGECKO_ID[x.spec.asset], x.m.startTs.toNumber(), now);
      const hi = Math.max(...pts.map(p => p.p)), lo = Math.min(...pts.map(p => p.p));
      touched.set(x.pda.toBase58(), x.spec.kind === 'touch-up' ? hi >= x.spec.k! : lo <= x.spec.k!);
    } catch { /* unknown: fall back to the model */ }
  }));
  const markets = items.map(({ pda, m, name, spec }) => {
    const st = marketState(m);
    const endTs = m.endTs.toNumber();
    const a = edge?.assets[spec.asset];
    const hit = touched.get(pda.toBase58()) ?? false;
    const model = !st.resolved && !st.expired && a?.spot && a.vol ? fairValue({ ...spec, closeTime: endTs }, a.spot, a.vol, now) : null;
    const fair = hit && !st.resolved ? 1 : model;
    const mirror = edge?.markets.find(e => sameSpec(spec, e) && Math.abs(e.closeTime - endTs) < 600) ?? null;
    return {
      address: pda.toBase58(), marketId: m.marketId.toNumber(), name, spec, rule: ruleText(spec, endTs),
      startTs: m.startTs.toNumber(), endTs, price: st.price, fair, edge: fair == null ? null : fair - st.price,
      liquidity: st.lEff > 0 ? st.lEff * Math.exp(-0.5 * Math.pow(phiInvSafe(st.price), 2)) / Math.sqrt(2 * Math.PI) / 1e6 : 0,
      resolved: st.resolved, winner: st.winner,
      kalshi: mirror ? { ticker: mirror.ticker, mid: mirror.mid } : null,
      mirror: !(spec.kind === 'terminal' && spec.hi == null && endTs - m.startTs.toNumber() <= 12 * 3600),
      hit,
    } satisfies CradaPmMarket;
  }).sort((x, y) => Number(x.resolved) - Number(y.resolved) || x.endTs - y.endTs);
  return { markets, cluster: CLUSTER, builder: builderAddress().toBase58() };
}

// inverse normal CDF (Acklam), for the pool value V = L·φ(Φ⁻¹(P))
function phiInvSafe(p: number): number {
  const q = Math.min(1 - 1e-9, Math.max(1e-9, p));
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (q < pl) { const r = Math.sqrt(-2 * Math.log(q)); return (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1); }
  if (q > 1 - pl) { const r = Math.sqrt(-2 * Math.log(1 - q)); return -(((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1); }
  const r = q - 0.5, s = r * r;
  return (((((a[0] * s + a[1]) * s + a[2]) * s + a[3]) * s + a[4]) * s + a[5]) * r / (((((b[0] * s + b[1]) * s + b[2]) * s + b[3]) * s + b[4]) * s + 1);
}

// ── keeper ───────────────────────────────────────────────────────────────

const STEP: Record<Asset, number> = { BTC: 500, ETH: 25, SOL: 1 };
const SEED_USDC = 100;
const FLASH_HOURS = 6;          // flash markets end on the next 6-hour UTC boundary at least 2h away
const MAX_MIRRORS = 6;
const MAX_CREATE_PER_RUN = 2;

export interface KeeperReport { settled: { name: string; side: 'yes' | 'no'; evidence: string; tx: string }[]; created: { name: string; price: number; tx: string }[]; skipped: string[]; balances: { sol: number; usdc: number } }

async function balances(c: Connection, owner: PublicKey) {
  const ata = getAssociatedTokenAddressSync(NET.usdc, owner);
  const [lamports, usdc] = await Promise.all([c.getBalance(owner), c.getTokenAccountBalance(ata).then(b => Number(b.value.uiAmount ?? 0)).catch(() => 0)]);
  return { sol: lamports / 1e9, usdc };
}

async function evidence(spec: PmSpec, startTs: number, endTs: number) {
  const id = COINGECKO_ID[spec.asset];
  if (spec.kind === 'terminal') {
    const pts = await getRange(id, endTs - 1800, endTs + 1800);
    if (!pts.length) throw new Error('no CoinGecko price around expiry yet');
    const at = pts.reduce((best, x) => (Math.abs(x.t - endTs) < Math.abs(best.t - endTs) ? x : best));
    return { at: at.p, high: at.p, low: at.p, text: `${spec.asset} ${at.p.toFixed(2)} USD at ${new Date(at.t * 1000).toISOString()}` };
  }
  const pts = await getRange(id, startTs, endTs);
  if (!pts.length) throw new Error('no CoinGecko prices for the market window');
  const high = Math.max(...pts.map(x => x.p)), low = Math.min(...pts.map(x => x.p));
  return { at: pts[pts.length - 1].p, high, low, text: `${spec.asset} high ${high.toFixed(2)} / low ${low.toFixed(2)} USD, ${new Date(startTs * 1000).toISOString()} to ${new Date(endTs * 1000).toISOString()}` };
}

export async function runKeeper(opts: { create?: boolean } = {}): Promise<KeeperReport> {
  const client = signClient();
  const c = client.connection;
  const me = builderAddress();
  const report: KeeperReport = { settled: [], created: [], skipped: [], balances: await balances(c, me) };
  const now = Math.floor(Date.now() / 1000);
  const items = await builderMarkets(client);

  // 1. settle expired markets (CoinGecko evidence goes on-chain in a memo, same transaction)
  for (const { pda, m, name, spec } of items) {
    if (m.resolved || m.endTs.toNumber() > now - 120) continue;
    try {
      const ev = await evidence(spec, m.startTs.toNumber(), m.endTs.toNumber());
      const side = settles(spec, ev.at, ev.high, ev.low) ? 'yes' : 'no';
      const memo = new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [], data: Buffer.from(`Crada settlement · ${name} · ${side.toUpperCase()} · ${ev.text} · source: CoinGecko API`.slice(0, 500)) });
      const ix = await client.ix.resolveMarket({ signer: me, market: pda, side });
      const tx = await client.sendIxs([ix, memo]);
      report.settled.push({ name, side, evidence: ev.text, tx });
    } catch (e) {
      report.skipped.push(`settle ${name}: ${e instanceof Error ? e.message : e}`);
    }
  }
  if (opts.create === false) return report;

  // 2. keep the builder funded with test USDC (devnet faucet, 1 claim per hour)
  if (CLUSTER === 'devnet' && report.balances.usdc < SEED_USDC * 3) {
    await fetch(FAUCET, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallet: me.toBase58() }) }).catch(() => {});
    report.balances = await balances(c, me);
  }
  if (report.balances.sol < 0.06) { report.skipped.push('create: builder wallet is low on SOL'); return report; }

  // 3. decide what should exist: mirrors of Edge's busiest Kalshi crypto markets + one flash market per asset
  const edge = await getEdgeData();
  const live = items.filter(x => !x.m.resolved && x.m.endTs.toNumber() > now);
  const has = (spec: PmSpec, endTs: number) => live.some(x => sameSpec(x.spec, spec) && Math.abs(x.m.endTs.toNumber() - endTs) < 600);
  const want: { spec: PmSpec; endTs: number; fair: number }[] = [];

  // flash markets first (they show the full create → trade → settle cycle within hours), then mirrors
  const H = FLASH_HOURS * 3600;
  const flashEnd = Math.ceil((now + 2 * 3600) / H) * H;
  for (const asset of ['BTC', 'ETH', 'SOL'] as Asset[]) {
    const a = edge.assets[asset];
    if (!a.spot || !a.vol) continue;
    const spec: PmSpec = { asset, kind: 'terminal', lo: Math.round(a.spot / STEP[asset]) * STEP[asset], hi: null, k: null };
    const flashLive = live.some(x => x.spec.asset === asset && x.spec.kind === 'terminal' && x.spec.hi == null && x.m.endTs.toNumber() - now < 12 * 3600);
    if (!flashLive) want.push({ spec, endTs: flashEnd, fair: fairValue({ ...spec, closeTime: flashEnd }, a.spot, a.vol, now) });
  }

  const mirrors = edge.markets
    .filter(e => e.closeTime > now + 3 * 3600 && e.closeTime < now + 40 * 86400 && e.fair > 0.03 && e.fair < 0.97)
    .sort((a, b) => b.volume24h - a.volume24h);
  for (const e of mirrors) {
    if (want.length + live.filter(x => edge.markets.some(k => sameSpec(x.spec, k))).length >= MAX_MIRRORS) break;
    const spec: PmSpec = { asset: e.asset, kind: e.kind, lo: e.lo, hi: e.hi, k: e.k };
    if (!has(spec, e.closeTime)) want.push({ spec, endTs: e.closeTime, fair: e.fair });
  }
  // 4. create them, seeded at Crada's fair value
  for (const w of want.slice(0, MAX_CREATE_PER_RUN)) {
    const name = specName(w.spec, w.endTs);
    try {
      const initialPriceBps = Math.min(9900, Math.max(100, Math.round(w.fair * 10_000)));
      const r = await client.send.createMarket({ name, durationSecs: w.endTs - Math.floor(Date.now() / 1000), initialPriceBps, depositUsdc: SEED_USDC });
      report.created.push({ name, price: initialPriceBps / 10_000, tx: r.signature });
    } catch (e) {
      report.skipped.push(`create ${name}: ${e instanceof Error ? e.message : e}`);
    }
  }
  report.balances = await balances(c, me);
  return report;
}

// ── gas drip: the pm-AMM faucet's devnet SOL is often drained, so Crada covers visitors' network fees ──
const GAS_SOL = 0.01;
const dripped = new Map<string, number>(); // wallet -> last drip (per server instance)

export async function dripGas(wallet: string): Promise<{ sent: boolean; sol: number; reason?: string; tx?: string }> {
  if (CLUSTER !== 'devnet') return { sent: false, sol: 0, reason: 'devnet only' };
  const to = new PublicKey(wallet);
  const c = conn();
  const sol = (await c.getBalance(to)) / 1e9;
  if (sol >= 0.003) return { sent: false, sol, reason: 'has enough SOL' };
  const last = dripped.get(wallet) ?? 0;
  if (Date.now() - last < 10 * 60_000) return { sent: false, sol, reason: 'recently topped up' };
  const { SystemProgram, Transaction, sendAndConfirmTransaction } = await import('@solana/web3.js');
  const kp = builder();
  if ((await c.getBalance(kp.publicKey)) / 1e9 < 0.2) return { sent: false, sol, reason: 'Crada gas reserve is low' };
  const tx = await sendAndConfirmTransaction(c, new Transaction().add(SystemProgram.transfer({ fromPubkey: kp.publicKey, toPubkey: to, lamports: Math.round(GAS_SOL * 1e9) })), [kp], { commitment: 'confirmed' });
  dripped.set(wallet, Date.now());
  return { sent: true, sol: sol + GAS_SOL, tx };
}

/** For the mobile trading routes. */
export const pmConnection = conn;
export const pmReadClient = readClient;
export const PM_USDC = NET.usdc;
