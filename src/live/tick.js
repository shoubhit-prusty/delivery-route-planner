import { config } from '../config.js';
import { pool, withTransaction } from '../db/pool.js';
import { DELIVERED, ON_THE_WAY, saveNotifications, sendNotifications } from '../notifications/outbox.js';
import { requestPlan } from '../planning/queue.js';
import { announceChange } from './changes.js';

export const TICK_MS = 1000;

// Moves one store's clock forward and does everything that is now due:
// deliver orders, bring riders back, and send free riders out.
export async function tickStore(storeId, { minutes = (TICK_MS / 60_000) * config.simulationSpeed, waitMs = TICK_MS * 0.9 } = {}) {
  const needsPlan = await withTransaction(async (client) => {
    // This also locks the store. The ticked_at check means that two worker
    // processes can't both move the same clock.
    const { rows } = await client.query(
      `UPDATE stores SET clock_minutes = clock_minutes + $2, ticked_at = clock_timestamp()
       WHERE id = $1 AND running AND ticked_at <= clock_timestamp() - $3 * interval '1 millisecond'
       RETURNING *`,
      [storeId, minutes, waitMs],
    );
    if (rows.length === 0) return null;
    const store = rows[0];
    const clock = store.clock_minutes;

    const delivered = await client.query(
      `UPDATE orders SET status = 'delivered'
       WHERE store_id = $1 AND status = 'on_the_way' AND arrive_at <= $2 RETURNING id`,
      [storeId, clock],
    );
    await saveNotifications(client, DELIVERED, delivered.rows.map((order) => order.id));
    await client.query('UPDATE trips SET finished = true WHERE store_id = $1 AND NOT finished AND returns_at <= $2', [storeId, clock]);

    const plans = await client.query(
      `SELECT routes, store_version, status FROM plans
       WHERE store_id = $1 AND status <> 'failed' ORDER BY finished_at DESC NULLS FIRST LIMIT 1`,
      [storeId],
    );
    const newest = plans.rows[0];
    if (newest && newest.status !== 'done') return false; // a better plan is on its way: wait for it

    const waitingRows = await client.query("SELECT id, deadline FROM orders WHERE store_id = $1 AND status = 'waiting'", [storeId]);
    const waiting = new Map(waitingRows.rows.map((order) => [order.id, order.deadline]));

    let left = 0;
    let planIsLate = false;
    if (newest) {
      const free = await client.query('SELECT id FROM riders WHERE store_id = $1 AND free_at <= $2', [storeId, clock]);
      for (const { id: riderId } of free.rows) {
        const route = newest.routes.find((r) => r.riderId === riderId);
        if (!route?.stops.length || !route.stops.every((stop) => waiting.has(stop.orderId))) continue;

        const shift = clock - route.leaveAt; // leaving early or late moves every arrival
        if (route.stops.some((stop) => stop.arriveAt + shift > waiting.get(stop.orderId))) {
          planIsLate = true;
          continue;
        }
        await startTrip(client, storeId, route, clock, shift);
        route.stops.forEach((stop) => waiting.delete(stop.orderId));
        left++;
      }
    }
    if (left > 0) await client.query('UPDATE stores SET version = version + 1 WHERE id = $1', [storeId]);

    // Orders with no route yet need a new plan if anything changed since the
    // last one. Checking the data (not remembering events) means a crash can't
    // make us forget.
    const planned = new Set(newest?.routes.flatMap((route) => route.stops.map((stop) => stop.orderId)));
    const isOutOfDate = !newest || newest.store_version !== store.version + (left > 0 ? 1 : 0);
    const hasUnplanned = [...waiting.keys()].some((id) => !planned.has(id));
    if (planIsLate || (hasUnplanned && isOutOfDate)) return true;

    // Stop the clock when there is nothing left to do.
    const trips = await client.query('SELECT 1 FROM trips WHERE store_id = $1 AND NOT finished LIMIT 1', [storeId]);
    if (trips.rows.length === 0 && ![...waiting.keys()].some((id) => planned.has(id))) {
      await client.query('UPDATE stores SET running = false WHERE id = $1', [storeId]);
    }
    return false;
  });

  if (needsPlan === null) return;
  if (needsPlan) await requestPlan(storeId);
  announceChange(storeId);
}

async function startTrip(client, storeId, route, clock, shift) {
  const orderIds = route.stops.map((stop) => stop.orderId);
  const returnsAt = route.returnAt + shift;
  const { rows } = await client.query(
    'INSERT INTO trips (store_id, rider_id, left_at, returns_at) VALUES ($1, $2, $3, $4) RETURNING id',
    [storeId, route.riderId, clock, returnsAt],
  );
  await client.query('UPDATE riders SET free_at = $2 WHERE id = $1', [route.riderId, returnsAt]);
  await client.query(
    `UPDATE orders SET status = 'on_the_way', trip_id = $1, arrive_at = stop.arrive_at
     FROM unnest($2::uuid[], $3::float8[]) AS stop (order_id, arrive_at)
     WHERE orders.id = stop.order_id`,
    [rows[0].id, orderIds, route.stops.map((stop) => stop.arriveAt + shift)],
  );
  await saveNotifications(client, ON_THE_WAY, orderIds);
}

// Starts or pauses a store's clock.
export async function setRunning(storeId, running) {
  const { rowCount } = await pool.query('UPDATE stores SET running = $2, ticked_at = now() WHERE id = $1', [storeId, running]);
  return rowCount === 1;
}

// About once a second: ticks every running store, then sends waiting messages.
export function startTicker() {
  let stopped = false;
  let current = Promise.resolve();
  const timer = setInterval(() => {
    current = current.then(async () => {
      if (stopped) return;
      const { rows } = await pool.query('SELECT id FROM stores WHERE running');
      for (const { id } of rows) {
        await tickStore(id).catch((error) => console.error(`Store ${id}:`, error.message));
      }
      await sendNotifications();
    }).catch((error) => console.error('Ticker:', error.message));
  }, TICK_MS);

  return () => {
    stopped = true;
    clearInterval(timer);
    return current;
  };
}
