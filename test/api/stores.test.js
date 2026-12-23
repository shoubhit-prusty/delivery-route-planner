import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { app, closeAll, createDemo as demo, post } from './helpers.js';

after(closeAll);

const order = { customerName: 'Asha', lat: 20.3, lng: 85.83 };

test('creates a demo store with riders and waiting orders', async () => {
  const state = await demo({ orderCount: 8, riderCount: 2 });
  assert.equal(state.riders.length, 2);
  assert.deepEqual(state.orders.map((o) => o.number), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(state.orders.every((o) => o.status === 'waiting'));
});

test('creates a store and adds an order', async () => {
  const created = await post('/api/stores', {
    name: 'Shop', lat: 20.29, lng: 85.82, riders: [{ name: 'Ravi', bagLimit: 10 }],
  });
  assert.equal(created.statusCode, 201);
  const { store } = created.json();
  assert.equal((await post(`/api/stores/${store.id}/orders`, order)).statusCode, 201);

  const state = (await app.inject(`/api/stores/${store.id}`)).json();
  assert.equal(state.orders[0].customerName, 'Asha');
  assert.equal(state.orders[0].deadline, 90);
});

test('orders added at the same moment get different numbers', async () => {
  const { store } = await demo({ orderCount: 1 });
  const results = await Promise.all(Array.from({ length: 10 }, () => post(`/api/stores/${store.id}/orders`, order)));
  assert.ok(results.every((r) => r.statusCode === 201));
  assert.equal(new Set(results.map((r) => r.json().number)).size, 10);
});

test('stops one visitor from creating endless stores', async () => {
  const statuses = [];
  for (let i = 0; i < 21; i++) statuses.push((await app.inject({ method: 'POST', url: '/api/demo', payload: { orderCount: 1 }, remoteAddress: '10.0.0.9' })).statusCode);
  assert.equal(statuses.at(0), 201);
  assert.equal(statuses.at(-1), 429);
});

test('rejects bad input with a clear message', async () => {
  const { store } = await demo({ orderCount: 1 });
  const url = `/api/stores/${store.id}/orders`;
  assert.match((await post(url, { ...order, lat: 200 })).json().error, /lat/);
  assert.match((await post(url, { ...order, lat: 28.6, lng: 77.2 })).json().error, /within 30 km/);
  assert.equal((await post(url, { ...order, size: 0 })).statusCode, 400);
  assert.equal((await app.inject('/api/stores/not-an-id')).statusCode, 400);
  assert.equal((await app.inject('/api/stores/00000000-0000-4000-8000-000000000000')).statusCode, 404);
});
