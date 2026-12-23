import './setup.js';
import http from 'node:http';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';

// A pretend OSRM server, so the tests need no internet.
let requests = 0;
let broken = false;
const server = http.createServer((request, response) => {
  requests++;
  const count = request.url.split('/').at(-1).split('?')[0].split(';').length;
  const durations = Array.from({ length: count }, (_, i) => Array.from({ length: count }, (_, j) => (i === j ? 0 : 600)));
  durations[0][1] = null; // no road
  response.statusCode = broken ? 500 : 200;
  response.end(JSON.stringify({ durations }));
});

const { config } = await import('../../src/config.js');
const { pool } = await import('../../src/db/pool.js');
const { redis } = await import('../../src/redis.js');
const { getTravelTable } = await import('../../src/planning/travelSource.js');

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  config.travelProvider = 'osrm';
  config.osrmUrl = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await pool.end();
  redis.disconnect();
});

// New places every run, so nothing is cached from an earlier run.
const randomPlaces = (count) => Array.from({ length: count }, () => ({ lat: Math.random() * 80, lng: Math.random() * 80 }));

test('fetches the table once, then uses the cache', async () => {
  const places = randomPlaces(3);
  const first = await getTravelTable(places);
  const second = await getTravelTable(places);
  assert.equal(requests, 1);
  assert.equal(first.source, 'osrm');
  assert.equal(first.travel[1][2], 10); // 600 seconds
  assert.ok(first.travel[0][1] > 0); // no road: estimated instead
  assert.deepEqual(first, second);

  await getTravelTable(places.slice(0, 2)); // fewer places are cached too
  assert.equal(requests, 1);
});

test('falls back to estimates when the service fails', async () => {
  broken = true;
  const result = await getTravelTable(randomPlaces(2));
  assert.equal(result.source, 'estimate');
  assert.ok(result.travel[0][1] > 0);
});
