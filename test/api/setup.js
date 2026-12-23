// Points the app at a separate test database. Import this before anything else.
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL ?? 'postgres://planner:planner@localhost:5434/planner_test';
process.env.DATABASE_URL = url;

// Redis database 1, and queue names no other test file uses.
process.env.REDIS_URL ??= 'redis://localhost:6380/1';
process.env.QUEUE_PREFIX = `test-${process.pid}`;
process.env.SOLVE_TIME_LIMIT_MS = '100';
process.env.TRAVEL_PROVIDER = 'estimate';
process.env.PINGFLOW_URL = ''; // tests must never message anyone

const name = new URL(url).pathname.slice(1);
if (!name.endsWith('_test')) throw new Error('The test database name must end with _test');

const adminUrl = new URL(url);
adminUrl.pathname = '/postgres';
const admin = new pg.Client({ connectionString: adminUrl.href });
await admin.connect();
try {
  await admin.query(`CREATE DATABASE ${pg.escapeIdentifier(name)}`);
} catch (error) {
  // Already there, or another test file is creating it right now.
  if (!['42P04', '23505'].includes(error.code)) throw error;
} finally {
  await admin.end();
}

const { migrate } = await import('../../src/db/migrate.js');
await migrate();
