import test from 'node:test';
import assert from 'node:assert/strict';
import { cheapestInsertion } from '../src/algorithm/cheapestInsertion.js';
import { checkPlan } from '../src/algorithm/checkPlan.js';
import { localSearch } from '../src/algorithm/localSearch.js';
import { relocate, reversePart, swap } from '../src/algorithm/moves.js';
import { scorePlan } from '../src/algorithm/route.js';
import { createSampleProblem } from '../src/data/sampleProblem.js';
import { A, B, C, D, smallProblem } from './smallProblem.js';

test('the three moves change routes as expected', () => {
  const routes = [[1, 2, 3], [4, 5]];
  assert.deepEqual(relocate(routes, 0, 2, 1, 0), [[0, [1, 2]], [1, [3, 4, 5]]]);
  assert.deepEqual(relocate(routes, 0, 0, 0, 2), [[0, [2, 3, 1]]]);
  assert.deepEqual(swap(routes, 0, 1, 1, 0), [[0, [1, 4, 3]], [1, [2, 5]]]);
  assert.deepEqual(swap(routes, 0, 0, 0, 2), [[0, [3, 2, 1]]]);
  assert.deepEqual(reversePart(routes, 0, 1, 2), [[0, [1, 3, 2]]]);
  assert.deepEqual(routes, [[1, 2, 3], [4, 5]]); // original untouched
});

test('fixes the bad plan from the worked example: 48 -> 28 minutes', () => {
  const problem = smallProblem();
  const bad = { routes: [[A, C], [B, D]], unassigned: [] };
  const better = localSearch(problem, bad);
  assert.equal(scorePlan(problem, bad).score, 48);
  assert.equal(scorePlan(problem, better).score, 28);
  assert.deepEqual(checkPlan(problem, better), []);
});

test('delivers an unassigned order when there is room', () => {
  const plan = localSearch(smallProblem(), { routes: [[A, B], [C]], unassigned: [D] });
  assert.deepEqual(plan.unassigned, []);
});

test('is always valid and never worse, on 30 random problems', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const problem = createSampleProblem({ seed });
    const before = cheapestInsertion(problem);
    const after = localSearch(problem, before);
    assert.deepEqual(checkPlan(problem, after), [], `seed ${seed}`);
    assert.ok(scorePlan(problem, after).score <= scorePlan(problem, before).score + 1e-6, `seed ${seed}`);
  }
});
