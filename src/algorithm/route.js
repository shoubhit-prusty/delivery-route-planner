// A route is a list of order numbers in delivery order, e.g. [3, 1, 7].
// The store (place 0) is not in the list, but every route starts and ends there.
const STORE = 0;

// An undelivered order costs far more than any detour, so delivering an order
// is always better than saving a few minutes.
const UNASSIGNED_PENALTY = 1000;

// rider.delay is how much later this rider can leave than the first free rider.
// Each minute costs a little per order, so an order goes to a rider who is free
// now unless waiting saves real travel.
const DELAY_COST = 0.1;
export const delayCost = (rider) => (rider.delay ?? 0) * DELAY_COST;

// Walks along a route and works out its times and bag load. startTime is when
// the rider leaves the store.
export function measureRoute(problem, route, startTime = 0) {
  let clock = startTime;
  let travel = 0;
  let load = 0;
  let place = STORE;
  const lateOrders = [];
  const arrivals = [];

  for (const order of route) {
    const minutes = problem.travel[place][order];
    travel += minutes;
    clock += minutes;
    arrivals.push(clock);
    if (clock > problem.orders[order].deadline) lateOrders.push(order);

    clock += problem.serviceMinutes;
    load += problem.orders[order].size;
    place = order;
  }

  travel += problem.travel[place][STORE]; // ride back
  clock += problem.travel[place][STORE];
  return { travel, load, arrivals, lateOrders, returnTime: clock };
}

// Can this rider do this route without overfilling the bag or being late?
export function isAllowed(problem, rider, route) {
  const { load, lateOrders } = measureRoute(problem, route, rider.startTime);
  return load <= rider.bagLimit && lateOrders.length === 0;
}

// A plan is { routes, unassigned }, where routes[i] belongs to riders[i].
// Lower score is better.
export function scorePlan(problem, plan) {
  const travel = plan.routes.reduce((sum, route) => sum + measureRoute(problem, route).travel, 0);
  const delay = plan.routes.reduce((sum, route, i) => sum + route.length * delayCost(problem.riders[i]), 0);
  return { travel, score: travel + delay + plan.unassigned.length * UNASSIGNED_PENALTY };
}
