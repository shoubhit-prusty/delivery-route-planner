import { measureRoute } from './route.js';

// Independent check of a finished plan. Returns a list of problems found;
// an empty list means the plan is valid.
export function checkPlan(problem, plan) {
  const errors = [];

  if (plan.routes.length !== problem.riders.length) {
    errors.push(`expected ${problem.riders.length} routes, got ${plan.routes.length}`);
  }

  const timesSeen = new Map();
  for (const order of [...plan.routes.flat(), ...plan.unassigned]) {
    timesSeen.set(order, (timesSeen.get(order) ?? 0) + 1);
  }
  for (let order = 1; order < problem.orders.length; order++) {
    const count = timesSeen.get(order) ?? 0;
    if (count === 0) errors.push(`order ${order} is missing`);
    if (count > 1) errors.push(`order ${order} appears ${count} times`);
  }

  plan.routes.forEach((route, i) => {
    const rider = problem.riders[i];
    if (!rider) return;
    const { load, lateOrders } = measureRoute(problem, route, rider.startTime);
    if (load > rider.bagLimit) errors.push(`rider ${rider.id} carries ${load}, limit ${rider.bagLimit}`);
    for (const order of lateOrders) errors.push(`order ${order} is late`);
  });

  return errors;
}
