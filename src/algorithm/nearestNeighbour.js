import { isAllowed } from './route.js';

// Baseline: each rider keeps going to the nearest order they can still deliver
// on time and fit in the bag. When nothing fits, the next rider starts.
export function nearestNeighbour(problem) {
  const waiting = new Set(problem.orders.keys());
  waiting.delete(0); // place 0 is the store

  const routes = problem.riders.map((rider) => {
    const route = [];
    while (true) {
      const place = route.at(-1) ?? 0;
      let nearest = null;
      for (const order of waiting) {
        const isNearer = nearest === null || problem.travel[place][order] < problem.travel[place][nearest];
        if (isNearer && isAllowed(problem, rider, [...route, order])) nearest = order;
      }
      if (nearest === null) return route;
      route.push(nearest);
      waiting.delete(nearest);
    }
  });

  return { routes, unassigned: [...waiting] };
}
