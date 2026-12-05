/**
 * Private-beta gate cookie. Signed with HMAC-SHA256 (Web Crypto, so it works in the proxy and in routes).
 * Value: <base64url(subject)>.<expiry seconds>.<base64url(signature)>
 */
export const GATE_COOKIE = 'crada_gate';
export const GATE_TTL = 12 * 3600; // re-checked against the allowlist at least twice a day

const b64u = (b: ArrayBuffer | Uint8Array) => Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString('base64url');
const enc = { encode: (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer> };

async function hmac(data: string): Promise<string> {
  const secret = process.env.CRADA_GATE_SECRET;
  if (!secret) throw new Error('CRADA_GATE_SECRET missing');
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

export async function signGate(subject: string, now = Math.floor(Date.now() / 1000), ttl = GATE_TTL): Promise<string> {
  const body = `${b64u(enc.encode(subject))}.${now + ttl}`;
  return `${body}.${await hmac(body)}`;
}

export async function verifyGate(value: string | undefined, now = Math.floor(Date.now() / 1000)): Promise<boolean> {
  if (!value) return false;
  const i = value.lastIndexOf('.');
  if (i < 0) return false;
  const body = value.slice(0, i), sig = value.slice(i + 1);
  const exp = Number(body.split('.')[1]);
  if (!Number.isFinite(exp) || exp < now) return false;
  try {
    const want = await hmac(body);
    if (want.length !== sig.length) return false;
    let diff = 0;
    for (let k = 0; k < want.length; k++) diff |= want.charCodeAt(k) ^ sig.charCodeAt(k);
    return diff === 0;
  } catch {
    return false;
  }
}

/** The subject of a valid gate cookie ('judge' for judge links), or null. */
export async function gateSubject(value: string | undefined): Promise<string | null> {
  if (!value || !(await verifyGate(value))) return null;
  return Buffer.from(value.split('.')[0], 'base64url').toString('utf8');
}
