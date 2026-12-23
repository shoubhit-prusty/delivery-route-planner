import { findCheapestPlace } from './cheapestInsertion.js';
import { relocate, reversePart, swap } from './moves.js';
import { delayCost, measureRoute } from './route.js';

const TINY = 1e-9; // ignore "savings" that are only rounding noise

// How much a change adds to the score (negative = saves), or null if it breaks a rule.
// Only the changed routes are measured, never the whole plan.
export function costOfChange(problem, routes, changes) {
  let extra = 0;
  for (const [rider, newRoute] of changes) {
    const { bagLimit, startTime } = problem.riders[rider];
    const { travel, load, lateOrders } = measureRoute(problem, newRoute, startTime);
    if (load > bagLimit || lateOrders.length > 0) return null;
    extra += travel - measureRoute(problem, routes[rider]).travel;
    extra += (newRoute.length - routes[rider].length) * delayCost(problem.riders[rider]);
  }
  return extra;
}

export function applyChange(routes, changes) {
  for (const [rider, newRoute] of changes) routes[rider] = newRoute;
}

// Lists every relocate, swap and 2-opt change for the current routes.
function* allChanges(routes) {
  for (let a = 0; a < routes.length; a++) {
    for (let i = 0; i < routes[a].length; i++) {
      for (let b = 0; b < routes.length; b++) {
        const lastPosition = a === b ? routes[b].length - 1 : routes[b].length;
        for (let j = 0; j <= lastPosition; j++) {
          if (a !== b || i !== j) yield relocate(routes, a, i, b, j);
        }
      }
      for (let b = a; b < routes.length; b++) {
        for (let j = a === b ? i + 1 : 0; j < routes[b].length; j++) yield swap(routes, a, i, b, j);
      }
      for (let j = i + 1; j < routes[a].length; j++) yield reversePart(routes, a, i, j);
    }
  }
}

function findImprovement(problem, routes) {
  for (const changes of allChanges(routes)) {
    const extra = costOfChange(problem, routes, changes);
    if (extra !== null && extra < -TINY) return changes;
  }
  return null;
}

// Shorter routes can make room for orders that did not fit before.
export function insertUnassigned(problem, plan) {
  plan.unassigned = plan.unassigned.filter((order) => {
    const best = findCheapestPlace(problem, plan.routes, order);
    if (!best) return true; // still does not fit
    plan.routes[best.riderIndex] = best.newRoute;
    return false;
  });
}

// Keeps making changes that help until no single change helps any more.
export function localSearch(problem, startPlan) {
  const plan = { routes: [...startPlan.routes], unassigned: [...startPlan.unassigned] };
  while (true) {
    insertUnassigned(problem, plan);
    const changes = findImprovement(problem, plan.routes);
    if (!changes) return plan;
    applyChange(plan.routes, changes);
  }
}
