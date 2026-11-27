import { db, initDb } from './client.js';
import { env } from '../config/env.js';

/**
 * Development-only reset. Drops every table in the public schema.
 * Refuses to run against NODE_ENV=production.
 */
async function reset(): Promise<void> {
  if (env.isProduction) {
    console.error('[reset] refused: NODE_ENV=production');
    process.exit(1);
  }
  await initDb();
  const { rows } = await db.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
  );
  if (rows.length) {
    const list = rows.map((r) => `"${r.tablename}"`).join(', ');
    await db.exec(`DROP TABLE IF EXISTS ${list} CASCADE`);
  }
  console.log(`[reset] dropped ${rows.length} table(s). Run "npm run db:migrate" then "npm run db:seed".`);
}

reset()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('[reset] failed:', error);
    process.exit(1);
  });
