/**
 * Crada mobile sessions: the phone's wallet signs a short message once; the server checks the Ed25519
 * signature and issues a token (wallet.expiry.hmac) that write routes require. No new dependencies.
 */
import { createHmac, createPublicKey, timingSafeEqual, verify } from 'crypto';
import bs58 from 'bs58';

const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex');
const DAY = 86400;
const key = () => {
  const s = process.env.ADMIN_SECRET;
  if (!s) throw new Error('ADMIN_SECRET missing');
  return createHmac('sha256', s).update('crada-mobile-session').digest();
};
const mac = (wallet: string, exp: number) => createHmac('sha256', key()).update(`${wallet}.${exp}`).digest('base64url');

export const signInMessage = (wallet: string, issued: string) => `Crada: sign in as ${wallet}\nIssued: ${issued}`;

/** Wallets return either the 64-byte signature, or the message with the signature before or after it. */
function sigCandidates(signed: Buffer, msgLen: number): Buffer[] {
  if (signed.length === 64) return [signed];
  if (signed.length === msgLen + 64) return [signed.subarray(signed.length - 64), signed.subarray(0, 64)];
  return [];
}

export function verifySignIn(wallet: string, message: string, signedB64: string): boolean {
  const m = message.match(/^Crada: sign in as (\S+)\nIssued: (\S+)$/);
  if (!m || m[1] !== wallet) return false;
  const age = Date.now() - Date.parse(m[2]);
  if (!(age > -60_000 && age < 10 * 60_000)) return false;
  const pub = createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(bs58.decode(wallet))]), format: 'der', type: 'spki' });
  const msg = Buffer.from(message, 'utf8');
  return sigCandidates(Buffer.from(signedB64, 'base64'), msg.length).some((sig) => verify(null, msg, pub, sig));
}

export function issueSession(wallet: string, days = 30) {
  const exp = Math.floor(Date.now() / 1000) + days * DAY;
  return `${wallet}.${exp}.${mac(wallet, exp)}`;
}

/** The wallet a valid session token belongs to, or null. */
export function sessionWallet(token: string | null): string | null {
  const [wallet, expS, sig] = (token ?? '').split('.');
  const exp = Number(expS);
  if (!wallet || !sig || !(exp > Date.now() / 1000)) return null;
  const want = Buffer.from(mac(wallet, exp));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? wallet : null;
}
