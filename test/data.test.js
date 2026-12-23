import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleProblem } from '../src/data/sampleProblem.js';
import { distanceKm } from '../src/data/travelTime.js';

test('the same seed always gives the same problem', () => {
  assert.deepEqual(createSampleProblem({ seed: 7 }), createSampleProblem({ seed: 7 }));
  assert.notDeepEqual(createSampleProblem({ seed: 7 }), createSampleProblem({ seed: 8 }));
});

test('one degree of latitude is about 111 km', () => {
  const km = distanceKm({ lat: 20, lng: 85 }, { lat: 21, lng: 85 });
  assert.ok(Math.abs(km - 111.2) < 0.1, `got ${km}`);
});

test('the travel table covers the store and every order', () => {
  const { travel } = createSampleProblem({ orderCount: 10 });
  assert.equal(travel.length, 11);
  travel.forEach((row, i) => {
    assert.equal(row.length, 11);
    assert.equal(row[i], 0);
  });
});
