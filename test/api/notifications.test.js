import http from 'node:http';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { closeAll, createDemo, get, pool, post, waitFor } from './helpers.js';

const { config } = await import('../../src/config.js');
const { setRunning, tickStore } = await import('../../src/live/tick.js');
const { sendNotifications } = await import('../../src/notifications/outbox.js');
const { startPlanWorker } = await import('../../src/planning/queue.js');

// A pretend PingFlow that remembers what it was asked to send.
let answer = 202;
let received = [];
const server = http.createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  received.push({ key: request.headers['idempotency-key'], ...JSON.parse(body) });
  response.statusCode = request.headers['x-api-key'] === 'test-key' ? answer : 401;
  response.end('{}');
});

let worker;
before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  config.pingflowUrl = `http://127.0.0.1:${server.address().port}`;
  config.pingflowApiKey = 'test-key';
  worker = await startPlanWorker();
});
after(async () => {
  await worker.close();
  server.close();
  server.closeAllConnections();
  await closeAll();
});

async function storeWithRiderOut() {
  await pool.query("UPDATE notifications SET status = 'failed' WHERE status = 'pending'"); // left by an earlier run
  received = [];
  const { store } = await createDemo({ orderCount: 1, riderCount: 1 });
  await post(`/api/stores/${store.id}/plans`);
  await waitFor(async () => (await get(`/api/stores/${store.id}`)).plan, 'the plan');
  await setRunning(store.id, true);
  await tickStore(store.id, { minutes: 1, waitMs: 0 });
  return store.id;
}
const makeDue = () => pool.query("UPDATE notifications SET next_try_at = now() WHERE status = 'pending'");

test('tells the customer when the rider leaves and when the order arrives, once each', async () => {
  answer = 202;
  const id = await storeWithRiderOut();
  await sendNotifications();
  assert.deepEqual(received.map((m) => m.template), ['order_on_the_way']);
  assert.equal(received[0].user.email, 'customer1@example.com');
  assert.ok(received[0].data.minutesAway > 0);

  await tickStore(id, { minutes: 60, waitMs: 0 });
  await sendNotifications();
  await sendNotifications();
  assert.deepEqual(received.map((m) => m.template), ['order_on_the_way', 'order_delivered']);
});

test('tries again with the same key when PingFlow is down', async () => {
  answer = 503;
  await storeWithRiderOut();
  await sendNotifications();
  answer = 202;
  await makeDue();
  await sendNotifications();
  await makeDue();
  await sendNotifications();
  assert.equal(received.length, 2);
  assert.equal(received[0].key, received[1].key);
});

test('gives up at once when the request itself is wrong', async () => {
  answer = 400;
  await storeWithRiderOut();
  await sendNotifications();
  await makeDue();
  await sendNotifications();
  assert.equal(received.length, 1);
});
