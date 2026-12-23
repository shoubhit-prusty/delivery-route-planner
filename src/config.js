try {
  process.loadEnvFile(); // reads .env
} catch {
  // no .env file: use the defaults below
}

const env = process.env;

export const config = {
  port: Number(env.PORT ?? 4000),
  databaseUrl: env.DATABASE_URL ?? 'postgres://planner:planner@localhost:5434/planner',
  redisUrl: env.REDIS_URL ?? 'redis://localhost:6380',
  queuePrefix: env.QUEUE_PREFIX ?? 'planner',
  solveTimeLimitMs: Number(env.SOLVE_TIME_LIMIT_MS ?? 1000),
  simulationSpeed: Number(env.SIMULATION_SPEED ?? 60),
  travelProvider: env.TRAVEL_PROVIDER ?? 'estimate',
  osrmUrl: env.OSRM_URL ?? 'https://router.project-osrm.org',
  pingflowUrl: env.PINGFLOW_URL?.replace(/\/$/, ''),
  pingflowApiKey: env.PINGFLOW_API_KEY,
  trustProxy: env.TRUST_PROXY === 'true',
  runWorkerInApi: (env.RUN_WORKER_IN_API ?? 'true') === 'true',
};

if (!['estimate', 'osrm'].includes(config.travelProvider)) {
  throw new Error('TRAVEL_PROVIDER must be "estimate" or "osrm"');
}
