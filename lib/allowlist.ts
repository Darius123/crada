import { redis } from '@/lib/redis';

/**
 * Private beta: only allowlisted emails and wallets can open the terminal.
 * The main list is the CRADA_ALLOWLIST env var on Netlify (comma separated, kept out of the public repo).
 * A Redis set `crada:allowlist` is also honoured when Redis is configured, so entries can be added without a deploy.
 * Emails and 0x addresses compare case-insensitively; Solana addresses exactly.
 */
export const ALLOWLIST_KEY = 'crada:allowlist';

export const norm = (id: string) => {
  const s = id.trim();
  return s.includes('@') || s.startsWith('0x') ? s.toLowerCase() : s;
};

export async function isAllowed(ids: string[]): Promise<boolean> {
  const wanted = [...new Set(ids.filter(Boolean).map(norm))];
  if (!wanted.length) return false;
  const env = (process.env.CRADA_ALLOWLIST ?? '').split(',').map(s => s.trim()).filter(Boolean).map(norm);
  if (wanted.some(w => env.includes(w))) return true;
  try {
    const hits = await redis.smismember(ALLOWLIST_KEY, wanted);
    return hits.some(h => h === 1);
  } catch {
    return false; // Redis unavailable: only the env list applies
  }
}
