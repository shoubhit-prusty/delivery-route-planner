import { distanceKm } from '../data/travelTime.js';
import { HttpError } from '../errors.js';
import { pool, withTransaction } from './pool.js';

export const MAX_WAITING_ORDERS = 90;
export const SERVICE_MINUTES = 3; // at each customer's door
const MAX_DISTANCE_KM = 30;

// Locks the store's row until the transaction ends, so changes to one store
// happen one at a time. Other stores are not affected.
export async function lockStore(client, storeId) {
  const { rows } = await client.query('SELECT * FROM stores WHERE id = $1 FOR UPDATE', [storeId]);
  if (rows.length === 0) throw new HttpError(404, 'Store not found');
  return rows[0];
}

// Creates a store with its riders and, optionally, its first orders.
export async function createStore({ name, lat, lng, riders, orders = [] }) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      'INSERT INTO stores (name, lat, lng) VALUES ($1, $2, $3) RETURNING *',
      [name, lat, lng],
    );
    const store = rows[0];
    for (const [i, rider] of riders.entries()) {
      await client.query(
        'INSERT INTO riders (store_id, number, name, bag_limit) VALUES ($1, $2, $3, $4)',
        [store.id, i + 1, rider.name, rider.bagLimit],
      );
    }
    for (const order of orders) await insertOrder(client, store, order);
    return store.id;
  });
}

export async function addOrder(storeId, order) {
  return withTransaction(async (client) => {
    const store = await lockStore(client, storeId);
    if (distanceKm(store, order) > MAX_DISTANCE_KM) {
      throw new HttpError(400, `Order must be within ${MAX_DISTANCE_KM} km of the store`);
    }
    const { rows } = await client.query(
      "SELECT count(*)::int AS waiting FROM orders WHERE store_id = $1 AND status = 'waiting'",
      [storeId],
    );
    if (rows[0].waiting >= MAX_WAITING_ORDERS) {
      throw new HttpError(409, `A store can have at most ${MAX_WAITING_ORDERS} waiting orders`);
    }
    await client.query('UPDATE stores SET version = version + 1 WHERE id = $1', [storeId]);
    return insertOrder(client, store, order);
  });
}

async function insertOrder(client, store, order) {
  const { rows } = await client.query(
    `INSERT INTO orders (store_id, number, customer_name, customer_email, lat, lng, size, deadline)
     VALUES ($1, (SELECT coalesce(max(number), 0) + 1 FROM orders WHERE store_id = $1), $2, $3, $4, $5, $6, $7)
     RETURNING id, number, deadline`,
    [store.id, order.customerName, order.customerEmail ?? null, order.lat, order.lng, order.size,
      store.clock_minutes + order.deliverWithinMinutes],
  );
  return rows[0];
}

// Everything the website needs to draw one store.
export async function getStoreState(storeId) {
  const [stores, riders, orders, trips, plans, pending] = await Promise.all([
    pool.query('SELECT id, name, lat, lng, clock_minutes AS "clockMinutes", running FROM stores WHERE id = $1', [storeId]),
    pool.query('SELECT id, number, name, bag_limit AS "bagLimit" FROM riders WHERE store_id = $1 ORDER BY number', [storeId]),
    pool.query(
      `SELECT id, number, customer_name AS "customerName", lat, lng, size, deadline, status,
              trip_id AS "tripId", arrive_at AS "arriveAt"
       FROM orders WHERE store_id = $1 ORDER BY number`,
      [storeId],
    ),
    pool.query(
      `SELECT id, rider_id AS "riderId", left_at AS "leftAt", returns_at AS "returnsAt"
       FROM trips WHERE store_id = $1 AND NOT finished`,
      [storeId],
    ),
    pool.query(
      `SELECT id, routes, unassigned, travel, baseline, travel_source AS "travelSource"
       FROM plans WHERE store_id = $1 AND status = 'done' ORDER BY finished_at DESC LIMIT 1`,
      [storeId],
    ),
    pool.query(
      "SELECT 1 FROM plans WHERE store_id = $1 AND status IN ('queued', 'running') LIMIT 1",
      [storeId],
    ),
  ]);
  if (stores.rows.length === 0) throw new HttpError(404, 'Store not found');
  return {
    store: stores.rows[0],
    serviceMinutes: SERVICE_MINUTES,
    riders: riders.rows,
    orders: orders.rows,
    trips: trips.rows, // riders who are out right now
    plan: plans.rows[0] ?? null, // the newest finished plan
    isPlanning: pending.rows.length > 0,
  };
}
