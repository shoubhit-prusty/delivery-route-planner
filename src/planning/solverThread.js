// Runs in its own thread. Planning keeps a CPU core busy for about a second, and
// on the main thread that would freeze every other request.
import { parentPort, workerData } from 'node:worker_threads';
import { nearestNeighbour } from '../algorithm/nearestNeighbour.js';
import { scorePlan } from '../algorithm/route.js';
import { solve } from '../algorithm/solve.js';

const { problem, timeLimitMs } = workerData;
const baseline = nearestNeighbour(problem);

parentPort.postMessage({
  // A different seed each time, so planning again explores different changes.
  plan: solve(problem, { steps: Infinity, timeLimitMs, seed: Math.floor(Math.random() * 2 ** 32) }),
  baseline: { ...baseline, travel: scorePlan(problem, baseline).travel },
});
