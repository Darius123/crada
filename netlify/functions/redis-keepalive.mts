// Runs daily: one write to Upstash so the free database never hits the 14-day inactivity deletion.
import type { Config } from '@netlify/functions';

export default async () => {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return console.log('keepalive: Upstash env missing');
  const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(['SET', 'crada:keepalive', new Date().toISOString()]) });
  console.log(`keepalive ${res.status}: ${await res.text()}`);
};

export const config: Config = { schedule: '17 6 * * *' };
