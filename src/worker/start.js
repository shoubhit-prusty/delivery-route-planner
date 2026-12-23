import { startPlanWorker } from '../planning/queue.js';

// Starts all background work. Returns a function that stops it.
export async function startWorker() {
  const planWorker = await startPlanWorker();
  return () => planWorker.close(); // waits for the current plan to finish
}
