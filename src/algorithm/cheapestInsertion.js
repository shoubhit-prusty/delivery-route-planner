import { delayCost, isAllowed } from './route.js';

// Extra minutes caused by visiting `order` at `position` in the route:
//   time(before -> order) + time(order -> after) - time(before -> after)
export function extraTime(problem, route, position, order) {
  const before = route[position - 1] ?? 0; // 0 is the store
  const after = route[position] ?? 0;
  const { travel } = problem;
  return travel[before][order] + travel[order][after] - travel[before][after];
}

// Tries every rider and every position, and returns the cheapest allowed one.
// Returns null when the order fits nowhere.
export function findCheapestPlace(problem, routes, order) {
  let best = null;
  routes.forEach((route, riderIndex) => {
    for (let position = 0; position <= route.length; position++) {
      const extra = extraTime(problem, route, position, order) + delayCost(problem.riders[riderIndex]);
      if (best && extra >= best.extra) continue; // cheap check first

      const newRoute = route.toSpliced(position, 0, order);
      if (isAllowed(problem, problem.riders[riderIndex], newRoute)) {
        best = { extra, riderIndex, newRoute };
      }
    }
  });
  return best;
}

// Greedy: take orders one by one, most urgent first, and put each one where it
// adds the least travel.
export function cheapestInsertion(problem) {
  const routes = problem.riders.map(() => []);
  const unassigned = [];

  const mostUrgentFirst = [...problem.orders.keys()]
    .slice(1)
    .sort((a, b) => problem.orders[a].deadline - problem.orders[b].deadline);

  for (const order of mostUrgentFirst) {
    const best = findCheapestPlace(problem, routes, order);
    if (best) routes[best.riderIndex] = best.newRoute;
    else unassigned.push(order);
  }

  return { routes, unassigned };
}
