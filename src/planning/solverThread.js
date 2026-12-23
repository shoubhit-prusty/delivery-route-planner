// Runs in its own thread. Planning keeps a CPU core busy for about a second, and
// on the main thread that would freeze every other request.
import { parentPort, workerData } from 'node:worker_threads';
import { nearestNeighbour } from '../algorithm/nearestNeighbour.js';
import { scorePlan } from '../algorithm/route.js';
import { solve } from '../algorithm/solve.js';

const { problem, timeLimitMs } = workerData;
const baseline = nearestNeighbour(problem);

parentPort.postMessage({
  plan: solve(problem, { steps: Infinity, timeLimitMs }),
  baseline: { ...baseline, travel: scorePlan(problem, baseline).travel },
});
