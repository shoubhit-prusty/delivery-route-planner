import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowed, measureRoute, scorePlan } from '../src/algorithm/route.js';
import { checkPlan } from '../src/algorithm/checkPlan.js';
import { A, B, C, D, smallProblem } from './smallProblem.js';

test('measures travel including the ride back', () => {
  const problem = smallProblem();
  assert.equal(measureRoute(problem, [A, B]).travel, 14);
  assert.equal(measureRoute(problem, []).travel, 0);
});

test('time at the door delays later stops but is not travel', () => {
  const result = measureRoute({ ...smallProblem(), serviceMinutes: 3 }, [A, B]);
  assert.deepEqual(result.arrivals, [5, 10]);
  assert.equal(result.travel, 14);
});

test('a route may use the exact limit, but not go over it', () => {
  const problem = smallProblem({ bagLimit: 2, deadlines: { [B]: 7 } });
  const [ravi] = problem.riders;
  assert.equal(isAllowed(problem, ravi, [A, B]), true); // B arrives at 7, bag holds 2
  assert.equal(isAllowed(problem, ravi, [C, B]), false); // B is late
  assert.equal(isAllowed(problem, ravi, [A, B, C]), false); // bag is overfull
});

test('a rider who starts later arrives later', () => {
  const problem = smallProblem({ deadlines: { [B]: 10 } });
  assert.deepEqual(measureRoute(problem, [A, B], 30).arrivals, [35, 37]);
  assert.equal(measureRoute(problem, [A, B], 30).returnTime, 44);
  assert.equal(isAllowed(problem, { bagLimit: 2, startTime: 3 }, [A, B]), true);
  assert.equal(isAllowed(problem, { bagLimit: 2, startTime: 4 }, [A, B]), false);
});

test('scores the good and bad plans from the worked example', () => {
  const problem = smallProblem();
  assert.equal(scorePlan(problem, { routes: [[A, C], [B, D]], unassigned: [] }).score, 48);
  assert.equal(scorePlan(problem, { routes: [[A, B], [C, D]], unassigned: [] }).score, 28);
  assert.equal(scorePlan(problem, { routes: [[A, B], [C]], unassigned: [D] }).score, 1024);
});

test('the checker catches every kind of broken plan', () => {
  const problem = smallProblem({ deadlines: { [D]: 7 } });
  const check = (routes, unassigned = []) => checkPlan(problem, { routes, unassigned }).join('; ');
  assert.equal(check([[A, B], [D, C]]), '');
  assert.match(check([[A, B], [D]]), /order 3 is missing/);
  assert.match(check([[A, B], [D, A]], [C]), /order 1 appears 2 times/);
  assert.match(check([[A, B, C], [D]]), /Ravi carries 3, limit 2/);
  assert.match(check([[A, B], [A, D]], [C]), /order 4 is late/);
});
