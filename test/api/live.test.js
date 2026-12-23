import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { app, closeAll, createDemo, get, pool, post, waitFor } from './helpers.js';

const { setRunning, tickStore } = await import('../../src/live/tick.js');
const { startPlanWorker } = await import('../../src/planning/queue.js');
const { announceChange } = await import('../../src/live/changes.js');

let worker;
before(async () => {
  worker = await startPlanWorker({ onFinished: announceChange });
});
after(async () => {
  await worker.close();
  await closeAll();
});

const state = (id) => get(`/api/stores/${id}`);
const tick = (id, minutes = 1) => tickStore(id, { minutes, waitMs: 0 });
const planned = (id) => waitFor(async () => {
  const current = await state(id);
  return !current.isPlanning && current.plan && current;
}, 'the plan');

async function startedStore(options) {
  const { store } = await createDemo(options);
  await post(`/api/stores/${store.id}/plans`);
  await planned(store.id);
  await setRunning(store.id, true);
  return store.id;
}

test('a whole day: every order is delivered on time, then the clock stops', async () => {
  const id = await startedStore({ orderCount: 20, riderCount: 3 });
  for (let i = 0; i < 400 && (await state(id)).store.running; i++) {
    await tick(id);
    await planned(id);
  }
  const end = await state(id);
  assert.equal(end.store.running, false);
  assert.equal(end.trips.length, 0);
  const delivered = end.orders.filter((order) => order.status === 'delivered');
  assert.equal(delivered.length + end.plan.unassigned.length, 20);
  assert.equal(delivered.length, 20);
  assert.ok(delivered.every((order) => order.arriveAt <= order.deadline));
});

test('an order added while riders are out goes on a later trip', async () => {
  const id = await startedStore({ orderCount: 6, riderCount: 1 });
  await tick(id);
  const out = await state(id);
  assert.equal(out.trips.length, 1);
  assert.ok(out.orders.every((order) => order.status === 'on_the_way'));

  const added = (await post(`/api/stores/${id}/orders`, {
    customerName: 'Late', lat: out.store.lat, lng: out.store.lng, deliverWithinMinutes: 300,
  })).json();
  const { plan } = await planned(id);
  const route = plan.routes.find((r) => r.stops.some((stop) => stop.orderId === added.id));
  assert.ok(route.leaveAt >= out.trips[0].returnsAt); // not before the rider is back
  assert.equal(route.stops.length, 1); // the orders already in the bag did not move

  await tick(id, out.trips[0].returnsAt); // the rider returns and leaves again
  const later = await state(id);
  assert.equal(later.orders.at(-1).status, 'on_the_way');
  assert.notEqual(later.orders.at(-1).tripId, out.trips[0].id);
});

test('two workers ticking together move the clock once', async () => {
  const id = await startedStore({ orderCount: 3 });
  await pool.query("UPDATE stores SET ticked_at = now() - interval '5 seconds' WHERE id = $1", [id]);
  await Promise.all([1, 2, 3].map(() => tickStore(id, { minutes: 1, waitMs: 900 })));
  assert.equal((await state(id)).store.clockMinutes, 1);
});

test('a plan that became too late is replaced, not followed', async () => {
  const id = await startedStore({ orderCount: 10, riderCount: 3 });
  await tick(id, 60); // a long delay before anyone could leave
  await planned(id);
  for (let i = 0; i < 300 && (await state(id)).store.running; i++) {
    await tick(id);
    await planned(id);
  }
  const { orders } = await state(id);
  assert.ok(orders.filter((order) => order.arriveAt !== null).every((order) => order.arriveAt <= order.deadline));
});

test('browsers get the state at once and after each change', async () => {
  await app.listen({ port: 0, host: '127.0.0.1' });
  const { store } = await createDemo({ orderCount: 2 });
  const messages = [];
  const socket = new WebSocket(`ws://127.0.0.1:${app.server.address().port}/api/stores/${store.id}/live`);
  socket.on('message', (data) => messages.push(JSON.parse(data)));
  await waitFor(() => messages.length > 0, 'the first message');

  await post(`/api/stores/${store.id}/orders`, { customerName: 'Asha', lat: store.lat, lng: store.lng });
  await waitFor(() => messages.some((m) => m.orders.length === 3 && m.plan), 'the update');
  socket.close();
});
