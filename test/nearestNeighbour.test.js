import test from 'node:test';
import assert from 'node:assert/strict';
import { nearestNeighbour } from '../src/algorithm/nearestNeighbour.js';
import { checkPlan } from '../src/algorithm/checkPlan.js';
import { createSampleProblem } from '../src/data/sampleProblem.js';
import { A, B, C, D, smallProblem } from './smallProblem.js';

test('always picks the nearest order', () => {
  assert.deepEqual(nearestNeighbour(smallProblem()), { routes: [[A, B], [C, D]], unassigned: [] });
});

test('leaves an order unassigned when nobody can reach it in time', () => {
  const plan = nearestNeighbour(smallProblem({ deadlines: { [D]: 6 } }));
  assert.deepEqual(plan.unassigned, [D]);
});

test('gives valid plans on 50 random problems', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const problem = createSampleProblem({ seed });
    assert.deepEqual(checkPlan(problem, nearestNeighbour(problem)), [], `seed ${seed}`);
  }
});
