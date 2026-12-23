import test from 'node:test';
import assert from 'node:assert/strict';
import { cheapestInsertion, extraTime, findCheapestPlace } from '../src/algorithm/cheapestInsertion.js';
import { checkPlan } from '../src/algorithm/checkPlan.js';
import { measureRoute } from '../src/algorithm/route.js';
import { createSampleProblem } from '../src/data/sampleProblem.js';
import { A, B, C, D, smallProblem } from './smallProblem.js';

test('adding B after A costs 4 extra minutes', () => {
  assert.equal(extraTime(smallProblem(), [A], 1, B), 4); // 2 further out, 2 further back
});

test('the shortcut formula matches measuring the whole route', () => {
  const problem = createSampleProblem({ seed: 3 });
  const route = [5, 12, 9, 30];
  for (let position = 0; position <= route.length; position++) {
    const longer = measureRoute(problem, route.toSpliced(position, 0, 20)).travel;
    const expected = longer - measureRoute(problem, route).travel;
    assert.ok(Math.abs(extraTime(problem, route, position, 20) - expected) < 1e-9);
  }
});

test('splits the worked example into east and west', () => {
  const { routes, unassigned } = cheapestInsertion(smallProblem());
  assert.deepEqual(routes.map((route) => route.toSorted()), [[A, B], [C, D]]);
  assert.deepEqual(unassigned, []);
});

test('returns null when the order fits nowhere', () => {
  assert.equal(findCheapestPlace(smallProblem({ bagLimit: 1 }), [[A], [B]], C), null);
});

test('gives valid plans on 50 random problems', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const problem = createSampleProblem({ seed });
    assert.deepEqual(checkPlan(problem, cheapestInsertion(problem)), [], `seed ${seed}`);
  }
});
