import { config } from '../config.js';
import { migrate } from '../db/migrate.js';
import { pool } from '../db/pool.js';
import { closeQueue } from '../planning/queue.js';
import { redis } from '../redis.js';
import { startWorker } from '../worker/start.js';
import { buildApp } from './app.js';

await migrate();
const app = await buildApp({ logger: true });
const stopWorker = config.runWorkerInApi ? await startWorker() : async () => {};
await app.listen({ port: config.port, host: '0.0.0.0' });

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await app.close(); // finish requests that are already running
    await stopWorker();
    await closeQueue();
    await pool.end();
    redis.disconnect();
  });
}
