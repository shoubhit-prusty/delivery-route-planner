import './setup.js';

const { buildApp } = await import('../../src/server/app.js');
const { pool } = await import('../../src/db/pool.js');
const { redis } = await import('../../src/redis.js');
const { closeQueue } = await import('../../src/planning/queue.js');

export { pool, redis };
export const app = await buildApp({ requestsPerMinute: 100_000 }); // tests ask far more often than people
export const post = (url, payload) => app.inject({ method: 'POST', url, payload });
export async function get(url) {
  const response = await app.inject(url);
  if (response.statusCode !== 200) throw new Error(`GET ${url}: ${response.statusCode} ${response.body}`);
  return response.json();
}
export const createDemo = async (options) => (await post('/api/demo', options)).json();

export async function waitFor(check, what, timeoutMs = 15_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

export async function closeAll() {
  await app.close();
  await closeQueue();
  await pool.end();
  redis.disconnect();
}
