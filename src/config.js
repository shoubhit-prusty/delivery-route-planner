try {
  process.loadEnvFile(); // reads .env
} catch {
  // no .env file: use the defaults below
}

const env = process.env;

export const config = {
  port: Number(env.PORT ?? 4000),
  databaseUrl: env.DATABASE_URL ?? 'postgres://planner:planner@localhost:5434/planner',
};
