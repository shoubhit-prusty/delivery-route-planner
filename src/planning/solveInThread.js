import { Worker } from 'node:worker_threads';

const EXTRA_TIME_MS = 15_000; // for the steps outside the time limit

export function solveInThread(problem, timeLimitMs) {
  return new Promise((resolve, reject) => {
    const thread = new Worker(new URL('./solverThread.js', import.meta.url), {
      workerData: { problem, timeLimitMs },
    });
    const timer = setTimeout(() => {
      reject(new Error('Planning took too long'));
      thread.terminate();
    }, timeLimitMs + EXTRA_TIME_MS);

    thread.once('message', resolve);
    thread.once('error', reject);
    thread.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('Planning stopped unexpectedly')); // ignored if already resolved
    });
  });
}
