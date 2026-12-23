import { createRandom } from './random.js';
import { buildTravelTable } from './travelTime.js';

export const STORE = { lat: 20.2961, lng: 85.8245 }; // Bhubaneswar

// Creates made-up orders around the store.
//
// Place 0 is always the store. Order number i is place i, so orders[0] is null.
// Times are minutes after the riders leave the store.
export function createSampleProblem({ seed = 1, orderCount = 50, riderCount = 5, bagLimit = 25 } = {}) {
  const random = createRandom(seed);
  const between = (min, max) => min + random() * (max - min);

  const orders = [null];
  for (let i = 1; i <= orderCount; i++) {
    orders.push({
      id: `O${i}`,
      lat: STORE.lat + between(-0.045, 0.045), // about 5 km each way
      lng: STORE.lng + between(-0.045, 0.045),
      size: Math.floor(between(1, 4)), // takes 1, 2 or 3 units of bag space
      deadline: Math.round(between(45, 150)),
    });
  }

  const riders = Array.from({ length: riderCount }, (_, i) => ({ id: `R${i + 1}`, bagLimit }));

  return {
    orders,
    riders,
    serviceMinutes: 3, // time spent at the door
    travel: buildTravelTable([STORE, ...orders.slice(1)]),
  };
}
