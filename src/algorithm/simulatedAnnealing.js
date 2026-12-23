import { createRandom } from '../data/random.js';
import { applyChange, costOfChange, insertUnassigned, localSearch } from './localSearch.js';
import { relocate, reversePart, swap } from './moves.js';
import { scorePlan } from './route.js';

const START_TEMPERATURE = 5; // minutes: early on, a 5 minute loss is accepted ~37% of the time
const END_TEMPERATURE = 0.05; // near the end, almost only improvements are accepted
const CHECK_EVERY = 500; // steps between clock checks

// Picks one random relocate, swap or 2-opt change. Returns null if the random
// pick makes no sense (for example, swapping an order with itself).
function randomChange(routes, random) {
  const pick = (count) => Math.floor(random() * count);
  const a = pick(routes.length);
  if (routes[a].length === 0) return null;
  const i = pick(routes[a].length);
  const b = pick(routes.length);

  switch (pick(3)) {
    case 0: {
      const j = pick(a === b ? routes[b].length : routes[b].length + 1);
      return a === b && i === j ? null : relocate(routes, a, i, b, j);
    }
    case 1: {
      const j = pick(routes[b].length);
      return routes[b].length === 0 || (a === b && i === j) ? null : swap(routes, a, i, b, j);
    }
    default: {
      const j = pick(routes[a].length);
      return i === j ? null : reversePart(routes, a, Math.min(i, j), Math.max(i, j));
    }
  }
}

// Local search stops when no single change helps. This escapes from there by
// sometimes accepting a worse plan: often while "hot", rarely once "cool".
// The best plan seen is always kept, so the result is never worse than the start.
export function simulatedAnnealing(problem, startPlan, { steps = 100_000, timeLimitMs = Infinity, seed = 1 } = {}) {
  const random = createRandom(seed);
  const startedAt = performance.now();
  const copy = (plan) => ({ routes: [...plan.routes], unassigned: [...plan.unassigned] });

  const current = copy(startPlan);
  let currentScore = scorePlan(problem, current).score;
  let best = copy(current);
  let bestScore = currentScore;
  let temperature = START_TEMPERATURE;

  for (let step = 0; step < steps; step++) {
    if (step % CHECK_EVERY === 0) {
      const progress = Math.max(step / steps, (performance.now() - startedAt) / timeLimitMs);
      if (progress >= 1) break;
      temperature = START_TEMPERATURE * (END_TEMPERATURE / START_TEMPERATURE) ** progress;

      if (current.unassigned.length > 0) {
        insertUnassigned(problem, current);
        currentScore = scorePlan(problem, current).score;
      }
    }

    const changes = randomChange(current.routes, random);
    if (changes) {
      const extra = costOfChange(problem, current.routes, changes);
      if (extra !== null && (extra <= 0 || random() < Math.exp(-extra / temperature))) {
        applyChange(current.routes, changes);
        currentScore += extra;
      }
    }

    if (currentScore < bestScore - 1e-9) {
      best = copy(current);
      bestScore = currentScore;
    }
  }

  return localSearch(problem, best);
}
