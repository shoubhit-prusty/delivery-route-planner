import { createSampleProblem, STORE } from './sampleProblem.js';

const RIDER_NAMES = ['Ravi', 'Sam', 'Anita', 'Meera', 'Imran', 'Priya', 'John', 'Kavya'];

// A made-up store that is ready to plan. The emails use example.com, a domain
// reserved for examples, so nothing can reach a real person.
export function createDemoStore({ orderCount, riderCount, seed }) {
  const { orders, riders } = createSampleProblem({ orderCount, riderCount, seed });
  return {
    name: 'QuickBite Bhubaneswar',
    ...STORE,
    riders: riders.map((rider, i) => ({ name: RIDER_NAMES[i], bagLimit: rider.bagLimit })),
    orders: orders.slice(1).map((order, i) => ({
      customerName: `Customer ${i + 1}`,
      customerEmail: `customer${i + 1}@example.com`,
      lat: order.lat,
      lng: order.lng,
      size: order.size,
      deliverWithinMinutes: order.deadline,
    })),
  };
}
