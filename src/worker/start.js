import { announceChange } from '../live/changes.js';
import { startTicker } from '../live/tick.js';
import { startPlanWorker } from '../planning/queue.js';

// Starts all background work. Returns a function that stops it.
export async function startWorker() {
  const planWorker = await startPlanWorker({ onFinished: announceChange });
  const stopTicker = startTicker();
  return async () => {
    await stopTicker();
    await planWorker.close(); // waits for the current plan to finish
  };
}
