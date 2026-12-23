import { config } from '../config.js';
import { checkPlan } from '../algorithm/checkPlan.js';
import { measureRoute, scorePlan } from '../algorithm/route.js';
import { pool, withTransaction } from '../db/pool.js';
import { lockStore, SERVICE_MINUTES } from '../db/stores.js';
import { solveInThread } from './solveInThread.js';
import { getTravelTable } from './travelSource.js';

const PACKING_MINUTES = 3; // allowed at the store before a trip
const MAX_TRIES = 5;

// Makes and saves a plan. If the orders change while it is thinking, the result
// is out of date, so it is thrown away and planning starts again.
export async function makePlan(planId) {
  const { rows } = await pool.query(
    "UPDATE plans SET status = 'running' WHERE id = $1 AND status IN ('queued', 'running') RETURNING store_id",
    [planId],
  );
  if (rows.length === 0) return; // already finished

  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    const snapshot = await readSnapshot(rows[0].store_id);
    const result = await planSnapshot(snapshot);
    if (await savePlan(planId, snapshot, result)) return;
  }
  throw new Error('Orders kept changing while planning');
}

// Reads the store, riders and waiting orders as they are at one moment.
async function readSnapshot(storeId) {
  return withTransaction(async (client) => {
    const store = await lockStore(client, storeId);
    const riders = await client.query('SELECT * FROM riders WHERE store_id = $1 ORDER BY number', [storeId]);
    const orders = await client.query(
      "SELECT * FROM orders WHERE store_id = $1 AND status = 'waiting' ORDER BY number",
      [storeId],
    );
    const plans = await client.query(
      "SELECT routes, unassigned FROM plans WHERE store_id = $1 AND status = 'done' ORDER BY finished_at DESC LIMIT 1",
      [storeId],
    );
    return { store, riders: riders.rows, orders: orders.rows, currentPlan: plans.rows[0] };
  });
}

// The search is partly random, so a new plan can be worse than the current one.
// Keeps the current plan unless the new one is really better. If the orders have
// changed, the current plan no longer passes the check and the new one is used.
function pickBetter(problem, newPlan, currentPlan, riders, orders) {
  if (!currentPlan) return newPlan;
  const number = new Map(orders.map((order, i) => [order.id, i + 1]));
  const current = {
    routes: riders.map((rider) => {
      const route = currentPlan.routes.find((r) => r.riderId === rider.id);
      return (route?.stops ?? []).map((stop) => number.get(stop.orderId));
    }),
    unassigned: currentPlan.unassigned.map((item) => number.get(item.orderId)),
  };
  const hasOldOrders = [...current.routes.flat(), ...current.unassigned].includes(undefined);
  if (hasOldOrders || checkPlan(problem, current).length > 0) return newPlan;
  return scorePlan(problem, newPlan).score < scorePlan(problem, current).score - 0.01 ? newPlan : current;
}

async function planSnapshot({ store, riders, orders, currentPlan }) {
  const { travel, source } = await getTravelTable([store, ...orders]);
  const problem = {
    orders: [null, ...orders.map(({ size, deadline }) => ({ size, deadline }))],
    riders: riders.map((rider) => ({
      id: rider.id,
      bagLimit: rider.bag_limit,
      // A rider who is out can only start the next trip after coming back.
      startTime: Math.max(store.clock_minutes, rider.free_at) + PACKING_MINUTES,
    })),
    serviceMinutes: SERVICE_MINUTES,
    travel,
  };
  const earliestStart = Math.min(...problem.riders.map((rider) => rider.startTime));
  for (const rider of problem.riders) rider.delay = rider.startTime - earliestStart;

  const { plan: newPlan, baseline } = await solveInThread(problem, config.solveTimeLimitMs);
  const plan = pickBetter(problem, newPlan, currentPlan, riders, orders);

  // Never save a broken plan, even if the algorithm has a bug.
  const errors = checkPlan(problem, plan);
  if (errors.length > 0) throw new Error(`Invalid plan: ${errors.join('; ')}`);

  const routes = plan.routes.map((route, i) => {
    const { startTime } = problem.riders[i];
    const measured = measureRoute(problem, route, startTime);
    return {
      riderId: riders[i].id,
      travel: measured.travel,
      leaveAt: startTime,
      returnAt: measured.returnTime,
      stops: route.map((order, j) => ({ orderId: orders[order - 1].id, arriveAt: measured.arrivals[j] })),
    };
  });

  const biggestBag = Math.max(...problem.riders.map((rider) => rider.bagLimit));
  const unassigned = plan.unassigned.map((order) => {
    const { size, deadline } = problem.orders[order];
    let reason = 'Riders are too busy to deliver it on time';
    if (size > biggestBag) reason = 'Too big for any bag';
    else if (earliestStart + travel[0][order] > deadline) reason = 'Too far away to reach in time';
    return { orderId: orders[order - 1].id, reason };
  });

  return {
    routes,
    unassigned,
    travel: routes.reduce((sum, route) => sum + route.travel, 0),
    baseline: {
      travel: baseline.travel,
      undelivered: baseline.unassigned.length,
      routes: baseline.routes.map((route) => route.map((order) => orders[order - 1].id)),
    },
    source,
  };
}

// Returns false when the orders changed since the snapshot.
async function savePlan(planId, snapshot, result) {
  return withTransaction(async (client) => {
    const store = await lockStore(client, snapshot.store.id);
    if (store.version !== snapshot.store.version) return false;
    await client.query(
      `UPDATE plans SET status = 'done', finished_at = clock_timestamp(), routes = $2, unassigned = $3, travel = $4,
              baseline = $5, travel_source = $6,
              store_version = $7
       WHERE id = $1`,
      [planId, JSON.stringify(result.routes), JSON.stringify(result.unassigned), result.travel,
        JSON.stringify(result.baseline), result.source, store.version],
    );
    return true;
  });
}
