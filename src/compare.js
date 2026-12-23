import { cheapestInsertion } from './algorithm/cheapestInsertion.js';
import { checkPlan } from './algorithm/checkPlan.js';
import { exactTravel } from './algorithm/exact.js';
import { localSearch } from './algorithm/localSearch.js';
import { nearestNeighbour } from './algorithm/nearestNeighbour.js';
import { scorePlan } from './algorithm/route.js';
import { solve } from './algorithm/solve.js';
import { createSampleProblem } from './data/sampleProblem.js';

// One problem could be lucky, so compare on many.
const PROBLEM_COUNT = 100;
const algorithms = {
  'nearest neighbour': nearestNeighbour,
  'cheapest insertion': cheapestInsertion,
  '+ local search': (problem) => localSearch(problem, cheapestInsertion(problem)),
  '+ simulated annealing': (problem) => solve(problem),
};

const problems = Array.from({ length: PROBLEM_COUNT }, (_, i) => createSampleProblem({ seed: i + 1 }));
const average = (numbers) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;

const results = Object.entries(algorithms).map(([name, solve]) => {
  const start = performance.now();
  const plans = problems.map(solve);
  const ms = (performance.now() - start) / PROBLEM_COUNT;

  plans.forEach((plan, i) => {
    const errors = checkPlan(problems[i], plan);
    if (errors.length) throw new Error(`${name}, problem ${i + 1}: ${errors.join('; ')}`);
  });

  return {
    name,
    ms,
    travel: plans.map((plan, i) => scorePlan(problems[i], plan).travel),
    unassigned: plans.map((plan) => plan.unassigned.length),
  };
});

// Travel is only comparable when both plans deliver everything: a plan that
// skips orders also travels less.
const baseline = results[0];
function travelChange(result) {
  const fair = problems.map((_, i) => i).filter((i) => !baseline.unassigned[i] && !result.unassigned[i]);
  const before = average(fair.map((i) => baseline.travel[i]));
  const after = average(fair.map((i) => result.travel[i]));
  return `${(((after - before) / before) * 100).toFixed(1)}% (${fair.length} problems)`;
}

console.log(`${PROBLEM_COUNT} problems, 50 orders and 5 riders each\n`);
console.table(
  Object.fromEntries(
    results.map((result) => [
      result.name,
      {
        'avg travel (min)': +average(result.travel).toFixed(1),
        'avg undelivered': +average(result.unassigned).toFixed(2),
        'all delivered': result.unassigned.filter((n) => n === 0).length,
        'travel vs baseline*': travelChange(result),
        'avg time (ms)': +result.ms.toFixed(1),
      },
    ]),
  ),
);
console.log('* only problems where both deliver every order');

// How close is the full planner to the best possible answer?
// Only small problems can be solved exactly.
const small = Array.from({ length: 50 }, (_, i) =>
  createSampleProblem({ seed: i + 1, orderCount: 10, riderCount: 3, bagLimit: 9 }));
const gaps = [];
for (const problem of small) {
  const best = exactTravel(problem);
  const plan = solve(problem);
  if (best === Infinity || plan.unassigned.length > 0) continue;
  gaps.push((scorePlan(problem, plan).travel / best - 1) * 100);
}
console.log(`\nAgainst the exact best answer (${small.length} problems, 10 orders, 3 riders):`);
console.log(`  compared:       ${gaps.length}`);
console.log(`  best possible:  ${gaps.filter((gap) => gap < 0.001).length}`);
console.log(`  average gap:    ${average(gaps).toFixed(2)}%`);
console.log(`  largest gap:    ${Math.max(...gaps).toFixed(2)}%`);
