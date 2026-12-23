import { cheapestInsertion } from './algorithm/cheapestInsertion.js';
import { checkPlan } from './algorithm/checkPlan.js';
import { nearestNeighbour } from './algorithm/nearestNeighbour.js';
import { scorePlan } from './algorithm/route.js';
import { createSampleProblem } from './data/sampleProblem.js';

// One problem could be lucky, so compare on many.
const PROBLEM_COUNT = 100;
const algorithms = { nearestNeighbour, cheapestInsertion };

const problems = Array.from({ length: PROBLEM_COUNT }, (_, i) => createSampleProblem({ seed: i + 1 }));

const results = Object.entries(algorithms).map(([name, solve]) => {
  const start = performance.now();
  const plans = problems.map(solve);
  const ms = (performance.now() - start) / PROBLEM_COUNT;

  plans.forEach((plan, i) => {
    const errors = checkPlan(problems[i], plan);
    if (errors.length) throw new Error(`${name}, problem ${i + 1}: ${errors.join('; ')}`);
  });

  return { name, ms, plans, scores: plans.map((plan, i) => scorePlan(problems[i], plan)) };
});

const average = (numbers) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;

console.log(`${PROBLEM_COUNT} problems, 50 orders and 5 riders each\n`);
console.table(
  results.map(({ name, ms, plans, scores }) => ({
    algorithm: name,
    'avg travel (min)': +average(scores.map((s) => s.travel)).toFixed(1),
    'avg unassigned': +average(plans.map((p) => p.unassigned.length)).toFixed(2),
    'all delivered': plans.filter((p) => p.unassigned.length === 0).length,
    'avg time (ms)': +ms.toFixed(2),
  })),
);

// Travel is only comparable when both plans deliver everything: a plan that
// skips orders also travels less.
const [baseline, greedy] = results;
const fair = problems.map((_, i) => i).filter((i) =>
  results.every(({ plans }) => plans[i].unassigned.length === 0));

if (fair.length > 0) {
  const before = average(fair.map((i) => baseline.scores[i].travel));
  const after = average(fair.map((i) => greedy.scores[i].travel));
  const change = ((after - before) / before) * 100;
  console.log(`Where both deliver everything (${fair.length} problems):`);
  console.log(`  ${before.toFixed(1)} -> ${after.toFixed(1)} min travel (${change > 0 ? '+' : ''}${change.toFixed(1)}%)`);
}
const wins = problems.filter((_, i) => greedy.scores[i].score < baseline.scores[i].score).length;
console.log(`Cheapest insertion has the better score in ${wins} of ${PROBLEM_COUNT} problems.`);
