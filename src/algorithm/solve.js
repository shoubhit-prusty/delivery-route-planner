import { cheapestInsertion } from './cheapestInsertion.js';
import { localSearch } from './localSearch.js';
import { simulatedAnnealing } from './simulatedAnnealing.js';

// The full planner: make a plan, fix it, then search for something better.
export function solve(problem, options) {
  return simulatedAnnealing(problem, localSearch(problem, cheapestInsertion(problem)), options);
}
