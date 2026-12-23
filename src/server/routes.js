import { z } from 'zod';
import { createDemoStore } from '../data/demoStore.js';
import { addOrder, createStore, getStoreState } from '../db/stores.js';
import { HttpError } from '../errors.js';
import { announceChange } from '../live/changes.js';
import { setRunning } from '../live/tick.js';
import { requestPlan } from '../planning/queue.js';

const place = {
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
};
const storeId = z.object({ id: z.uuid() });

const demoBody = z.object({
  orderCount: z.number().int().min(1).max(60).default(30),
  riderCount: z.number().int().min(1).max(8).default(5),
  seed: z.number().int().min(0).default(1),
});
const storeBody = z.object({
  name: z.string().trim().min(1).max(100),
  ...place,
  riders: z
    .array(z.object({ name: z.string().trim().min(1).max(50), bagLimit: z.number().int().min(1).max(100) }))
    .min(1)
    .max(20),
});
const orderBody = z.object({
  customerName: z.string().trim().min(1).max(100),
  customerEmail: z.email().optional(),
  ...place,
  size: z.number().int().min(1).max(100).default(1),
  deliverWithinMinutes: z.number().min(5).max(600).default(90),
});

const clockBody = z.object({ running: z.boolean() });

export async function routes(app) {
  // Creating data gets a stricter limit than reading it.
  const strict = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };

  app.post('/demo', strict, async (request, reply) => {
    const id = await createStore(createDemoStore(demoBody.parse(request.body ?? {})));
    return reply.code(201).send(await getStoreState(id));
  });

  app.post('/stores', strict, async (request, reply) => {
    const id = await createStore(storeBody.parse(request.body));
    return reply.code(201).send(await getStoreState(id));
  });

  app.get('/stores/:id', async (request) => getStoreState(storeId.parse(request.params).id));

  app.post('/stores/:id/orders', async (request, reply) => {
    const { id } = storeId.parse(request.params);
    const order = await addOrder(id, orderBody.parse(request.body));
    // The order is saved either way. If planning can't start, the user can still
    // press Optimize later.
    await requestPlan(id).catch((error) => request.log.error(error));
    return reply.code(201).send(order);
  });

  // 202 = accepted: the plan is made in the background.
  app.post('/stores/:id/plans', async (request, reply) => {
    const { id } = storeId.parse(request.params);
    return reply.code(202).send({ planId: await requestPlan(id) });
  });

  // Starts or pauses the simulated day.
  app.put('/stores/:id/clock', async (request) => {
    const { id } = storeId.parse(request.params);
    const { running } = clockBody.parse(request.body);
    if (!(await setRunning(id, running))) throw new HttpError(404, 'Store not found');
    announceChange(id);
    return { running };
  });
}
