import test from 'node:test';
import assert from 'node:assert/strict';
import { cheapestInsertion } from '../src/algorithm/cheapestInsertion.js';
import { checkPlan } from '../src/algorithm/checkPlan.js';
import { exactTravel } from '../src/algorithm/exact.js';
import { localSearch } from '../src/algorithm/localSearch.js';
import { isAllowed, measureRoute, scorePlan } from '../src/algorithm/route.js';
import { solve } from '../src/algorithm/solve.js';
import { createSampleProblem } from '../src/data/sampleProblem.js';
import { B, D, smallProblem } from './smallProblem.js';

const quick = { steps: 20_000 };

// Tries literally every plan. Slow and simple, so it is easy to trust.
function tryEverything(problem) {
  let best = Infinity;
  const routes = problem.riders.map(() => []);
  const place = (order) => {
    if (order === problem.orders.length) {
      if (routes.every((route, i) => isAllowed(problem, problem.riders[i], route))) {
        best = Math.min(best, routes.reduce((sum, r) => sum + measureRoute(problem, r).travel, 0));
      }
      return;
    }
    for (const route of routes) {
      for (let position = 0; position <= route.length; position++) {
        route.splice(position, 0, order);
        place(order + 1);
        route.splice(position, 1);
      }
    }
  };
  place(1);
  return best;
}

test('the exact solver solves the worked example', () => {
  assert.equal(exactTravel(smallProblem()), 28);
  assert.equal(exactTravel(smallProblem({ deadlines: { [B]: 6 } })), Infinity);
  assert.equal(exactTravel(smallProblem({ bagLimit: 1 })), Infinity);
});

test('the exact solver agrees with trying everything', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const problem = createSampleProblem({ seed, orderCount: 6, riderCount: 2, bagLimit: 8 });
    problem.orders.slice(1).forEach((order) => (order.deadline *= 0.4)); // make deadlines matter
    const expected = tryEverything(problem);
    const actual = exactTravel(problem);
    assert.ok(actual === expected || Math.abs(actual - expected) < 1e-6, `seed ${seed}: ${actual} vs ${expected}`);
  }
});

test('the full planner is valid and never worse than local search', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const problem = createSampleProblem({ seed });
    const plan = solve(problem, quick);
    const local = localSearch(problem, cheapestInsertion(problem));
    assert.deepEqual(checkPlan(problem, plan), [], `seed ${seed}`);
    assert.ok(scorePlan(problem, plan).score <= scorePlan(problem, local).score + 1e-6);
  }
});

test('the planner never beats the exact answer', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const problem = createSampleProblem({ seed, orderCount: 8, riderCount: 2 });
    const plan = solve(problem, quick);
    if (plan.unassigned.length === 0) {
      assert.ok(scorePlan(problem, plan).travel >= exactTravel(problem) - 1e-6, `seed ${seed}`);
    }
  }
});

test('gives an order to a free rider instead of one who is still out', () => {
  const problem = smallProblem({ bagLimit: 4 });
  problem.orders.length = 2; // only order A
  problem.travel = problem.travel.slice(0, 2).map((row) => row.slice(0, 2));
  Object.assign(problem.riders[0], { startTime: 40, delay: 40 });
  assert.deepEqual(solve(problem, quick).routes, [[], [1]]);
});

test('stops at the time limit', () => {
  const start = performance.now();
  solve(createSampleProblem(), { steps: Infinity, timeLimitMs: 200 });
  assert.ok(performance.now() - start < 1500);
});

test('copes with no orders and with orders nobody can deliver', () => {
  assert.deepEqual(solve(createSampleProblem({ orderCount: 0 }), quick).unassigned, []);
  assert.deepEqual(solve(smallProblem({ deadlines: { [D]: 1 } }), quick).unassigned, [D]);
});
