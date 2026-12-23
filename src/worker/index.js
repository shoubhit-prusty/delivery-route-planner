// Runs the background work as its own process: npm run worker
import { migrate } from '../db/migrate.js';
import { pool } from '../db/pool.js';
import { closeQueue } from '../planning/queue.js';
import { redis } from '../redis.js';
import { startWorker } from './start.js';

await migrate();
const stopWorker = await startWorker();
console.log('Worker started');

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await stopWorker();
    await closeQueue();
    await pool.end();
    redis.disconnect();
  });
}
