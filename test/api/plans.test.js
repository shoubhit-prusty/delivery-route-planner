import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { closeAll, createDemo, get, pool, post, waitFor } from './helpers.js';

const { requestPlan, startPlanWorker } = await import('../../src/planning/queue.js');
const { makePlan } = await import('../../src/planning/makePlan.js');

const newOrder = { customerName: 'Asha', lat: 20.3, lng: 85.83 };
let worker;
after(async () => {
  await worker?.close();
  await closeAll();
});

const waitForPlan = (id) => waitFor(async () => {
  const state = await get(`/api/stores/${id}`);
  return state.plan && !state.isPlanning && state;
}, 'the plan');

test('asking twice before planning starts gives one plan', async () => {
  const { store } = await createDemo({ orderCount: 3 });
  const [first, second] = await Promise.all([requestPlan(store.id), requestPlan(store.id)]);
  assert.equal(first, second);
});

test('plans in the background and uses every order once', async () => {
  worker = await startPlanWorker();
  const { store, orders } = await createDemo({ orderCount: 20, riderCount: 3 });
  assert.equal((await post(`/api/stores/${store.id}/plans`)).statusCode, 202);

  const { plan } = await waitForPlan(store.id);
  const planned = [...plan.routes.flatMap((r) => r.stops), ...plan.unassigned].map((stop) => stop.orderId);
  assert.deepEqual(planned.sort(), orders.map((o) => o.id).sort());
  assert.ok(plan.travel > 0);
  assert.equal(plan.baseline.routes.flat().length + plan.baseline.undelivered, orders.length);
});

test('a new order starts a new plan by itself', async () => {
  const { store } = await createDemo({ orderCount: 5 });
  const added = (await post(`/api/stores/${store.id}/orders`, newOrder)).json();
  const { plan } = await waitForPlan(store.id);
  assert.ok(plan.routes.some((route) => route.stops.some((stop) => stop.orderId === added.id)));
});

test('planning again never gives a worse plan', async () => {
  const { store } = await createDemo({ orderCount: 40, riderCount: 6 });
  let last = Infinity;
  for (let i = 0; i < 6; i++) {
    const { planId } = (await post(`/api/stores/${store.id}/plans`)).json();
    const { plan } = await waitFor(async () => {
      const state = await get(`/api/stores/${store.id}`);
      return state.plan?.id === planId && state;
    }, 'the plan');
    const score = plan.travel + plan.unassigned.length * 1000;
    assert.ok(score <= last + 1e-6, `${last} -> ${score}`);
    last = score;
  }
});

test('an order added while planning is not left out', async () => {
  const { store } = await createDemo({ orderCount: 10 });
  const { rows } = await pool.query('INSERT INTO plans (store_id) VALUES ($1) RETURNING id', [store.id]);
  const planning = makePlan(rows[0].id);
  await new Promise((resolve) => setTimeout(resolve, 60)); // planning takes at least 100 ms
  const { addOrder } = await import('../../src/db/stores.js');
  const added = await addOrder(store.id, { ...newOrder, size: 1, deliverWithinMinutes: 90 });
  await planning;

  const { plan } = await get(`/api/stores/${store.id}`);
  assert.equal(plan.id, rows[0].id);
  assert.ok(plan.routes.some((route) => route.stops.some((stop) => stop.orderId === added.id)));
});

test('explains why an order cannot be delivered', async () => {
  const { store } = await createDemo({ orderCount: 2 });
  await post(`/api/stores/${store.id}/orders`, { ...newOrder, size: 90 });
  await post(`/api/stores/${store.id}/orders`, { ...newOrder, lat: 20.5, deliverWithinMinutes: 5 });
  const { plan } = await waitFor(async () => {
    const state = await waitForPlan(store.id);
    return state.plan.unassigned.length === 2 && state;
  }, 'both problems');
  assert.deepEqual(plan.unassigned.map((u) => u.reason).sort(), ['Too big for any bag', 'Too far away to reach in time']);
});
