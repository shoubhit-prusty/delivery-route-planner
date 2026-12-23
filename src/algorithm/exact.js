// Finds the best possible plan. Far too slow for real use (work grows about 3x
// per order), so it is only used on small problems to check the fast planner.
//
// A "mask" is a number whose bits say which orders are in a group:
// binary 0101 means orders 1 and 3.
//
// Needs riders that are all alike and all start at time 0. Returns the least travel that delivers every
// order, or Infinity if that is impossible.
const MAX_ORDERS = 12;

export function exactTravel(problem) {
  const count = problem.orders.length - 1;
  if (count > MAX_ORDERS) throw new Error(`exactTravel supports at most ${MAX_ORDERS} orders`);
  if (problem.riders.some((r) => r.startTime)) throw new Error('riders must start at time 0');
  if (new Set(problem.riders.map((r) => r.bagLimit)).size > 1) throw new Error('riders must be alike');

  const oneRider = bestSingleRoutes(problem, count);
  const groups = 1 << count;

  // Add riders one at a time: this rider takes `part`, the others take the rest.
  let best = oneRider;
  for (let rider = 1; rider < problem.riders.length; rider++) {
    const next = new Float64Array(groups).fill(Infinity);
    for (let mask = 0; mask < groups; mask++) {
      for (let part = mask; ; part = (part - 1) & mask) {
        next[mask] = Math.min(next[mask], oneRider[part] + best[mask ^ part]);
        if (part === 0) break;
      }
    }
    best = next;
  }
  return best[groups - 1];
}

// Held-Karp (bitmask DP): for each group of orders, the least travel for one
// rider to deliver all of them on time and return.
//
// shortest[mask][last] = least travel to visit `mask`, ending at `last`.
// Time at the door depends only on how many orders are done, so the least
// travel is also the earliest arrival, and checking the deadline here is safe.
function bestSingleRoutes(problem, count) {
  const { travel, orders, serviceMinutes } = problem;
  const groups = 1 << count;
  const shortest = Array.from({ length: groups }, () => new Float64Array(count).fill(Infinity));
  const routeCost = new Float64Array(groups).fill(Infinity);
  routeCost[0] = 0;

  const reach = (mask, stop, minutes, stopsBefore) => {
    if (minutes + stopsBefore * serviceMinutes > orders[stop + 1].deadline) return;
    if (minutes < shortest[mask][stop]) shortest[mask][stop] = minutes;
  };
  for (let stop = 0; stop < count; stop++) reach(1 << stop, stop, travel[0][stop + 1], 0);

  for (let mask = 1; mask < groups; mask++) {
    let load = 0;
    let stops = 0;
    for (let stop = 0; stop < count; stop++) {
      if (mask & (1 << stop)) {
        load += orders[stop + 1].size;
        stops++;
      }
    }
    if (load > problem.riders[0].bagLimit) continue;

    for (let last = 0; last < count; last++) {
      const minutes = shortest[mask][last];
      if (minutes === Infinity) continue;
      routeCost[mask] = Math.min(routeCost[mask], minutes + travel[last + 1][0]);
      for (let next = 0; next < count; next++) {
        if (!(mask & (1 << next))) reach(mask | (1 << next), next, minutes + travel[last + 1][next + 1], stops);
      }
    }
  }
  return routeCost;
}
