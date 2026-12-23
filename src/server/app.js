import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { ZodError } from 'zod';
import { config } from '../config.js';
import { pool } from '../db/pool.js';
import { startSockets } from '../live/sockets.js';
import { redis } from '../redis.js';
import { routes } from './routes.js';

// Made by "npm run build". In development, Vite serves the website instead.
const WEBSITE = fileURLToPath(new URL('../../web/dist', import.meta.url));

export async function buildApp({ logger = false, requestsPerMinute = 300 } = {}) {
  const app = Fastify({ logger, trustProxy: config.trustProxy });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      const details = error.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`);
      return reply.code(400).send({ error: details.join('; ') });
    }
    const status = error.statusCode ?? 500;
    if (status >= 500) {
      request.log.error(error);
      return reply.code(status).send({ error: 'Something went wrong' }); // hide internal details
    }
    return reply.code(status).send({ error: error.message });
  });

  await app.register(rateLimit, { max: requestsPerMinute, timeWindow: '1 minute' });

  app.get('/health', async () => {
    await Promise.all([pool.query('SELECT 1'), redis.ping()]);
    return { ok: true };
  });
  await app.register(routes, { prefix: '/api' });
  if (existsSync(WEBSITE)) await app.register(fastifyStatic, { root: WEBSITE });

  const stopSockets = await startSockets(app.server);
  app.addHook('preClose', stopSockets); // open sockets would keep the server alive
  return app;
}
