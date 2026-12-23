import { Queue, Worker } from 'bullmq';
import { config } from '../config.js';
import { pool, withTransaction } from '../db/pool.js';
import { lockStore } from '../db/stores.js';
import { HttpError } from '../errors.js';
import { announceChange } from '../live/changes.js';
import { makePlan } from './makePlan.js';

const QUEUE = 'plans';
const TRIES = 3;
let queue;

function getQueue() {
  if (!queue) {
    queue = new Queue(QUEUE, {
      connection: { url: config.redisUrl, maxRetriesPerRequest: 2 },
      prefix: config.queuePrefix,
    });
    queue.on('error', (error) => console.error('Queue:', error.message));
  }
  return queue;
}

// The plan id is also the job id, so adding the same plan twice does nothing.
const enqueue = (planId) =>
  getQueue().add('plan', { planId }, {
    jobId: planId,
    attempts: TRIES,
    backoff: { type: 'exponential', delay: 500 },
    removeOnComplete: true,
    removeOnFail: true,
  });

// Asks for a new plan and returns its id. If one is already waiting to start,
// it will see the latest orders anyway, so that one is reused.
export async function requestPlan(storeId) {
  const planId = await withTransaction(async (client) => {
    await lockStore(client, storeId);
    const waiting = await client.query("SELECT id FROM plans WHERE store_id = $1 AND status = 'queued'", [storeId]);
    if (waiting.rows.length > 0) return waiting.rows[0].id;
    const created = await client.query('INSERT INTO plans (store_id) VALUES ($1) RETURNING id', [storeId]);
    return created.rows[0].id;
  });

  try {
    await enqueue(planId);
  } catch {
    await failPlan(planId);
    throw new HttpError(503, 'Planning is not available right now');
  }
  announceChange(storeId);
  return planId;
}

const failPlan = (planId) =>
  pool.query("UPDATE plans SET status = 'failed', finished_at = now() WHERE id = $1 AND status <> 'done'", [planId]);

export async function startPlanWorker({ onFinished = () => {} } = {}) {
  const worker = new Worker(
    QUEUE,
    async (job) => {
      await makePlan(job.data.planId);
    },
    { connection: { url: config.redisUrl, maxRetriesPerRequest: null }, prefix: config.queuePrefix, concurrency: 2 },
  );
  const finished = async (planId) => {
    const { rows } = await pool.query('SELECT store_id FROM plans WHERE id = $1', [planId]);
    if (rows.length > 0) await onFinished(rows[0].store_id);
  };
  const report = (error) => console.error('Plan worker:', error.message);

  worker.on('error', report);
  worker.on('completed', (job) => finished(job.data.planId).catch(report));
  worker.on('failed', (job, error) => {
    report(error);
    if (job && job.attemptsMade >= TRIES) {
      failPlan(job.data.planId).then(() => finished(job.data.planId)).catch(report);
    }
  });

  // If the app crashed after saving a plan but before queueing it, queue it now.
  const { rows } = await pool.query("SELECT id FROM plans WHERE status IN ('queued', 'running')");
  for (const { id } of rows) await enqueue(id);
  return worker;
}

export async function closeQueue() {
  await queue?.close();
}
