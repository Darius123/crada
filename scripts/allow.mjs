// Manage the private-beta allowlist.  node scripts/allow.mjs add|remove|list [email-or-wallet ...]
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
  .split('\n').filter(l => /^[A-Z_]+=/.test(l)).map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, '')]; }));
const url = env.UPSTASH_REDIS_REST_URL, token = env.UPSTASH_REDIS_REST_TOKEN;
const norm = s => (s.includes('@') || s.startsWith('0x') ? s.trim().toLowerCase() : s.trim());
const call = async cmd => (await (await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmd) })).json());

const [op, ...ids] = process.argv.slice(2);
const KEY = 'crada:allowlist';
if (op === 'add' && ids.length) console.log(await call(['SADD', KEY, ...ids.map(norm)]));
else if (op === 'remove' && ids.length) console.log(await call(['SREM', KEY, ...ids.map(norm)]));
else if (op === 'list') console.log(((await call(['SMEMBERS', KEY])).result ?? []).join('\n') || '(empty)');
else console.log('usage: node scripts/allow.mjs add|remove|list [email-or-wallet ...]');
