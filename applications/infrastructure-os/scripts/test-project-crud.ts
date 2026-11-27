import { initDb, db } from '../backend/db/client.js';
import { runMigrations } from '../backend/db/migrate.js';

async function main() {
  await initDb();
  await runMigrations();

  const companies = await db.query<{ id: string }>('SELECT id FROM companies LIMIT 1');
  const companyId = companies.rows[0]?.id;
  console.log('Company ID:', companyId);

  const projects = await db.query('SELECT id, code, name, country, state_code, city FROM projects WHERE deleted_at IS NULL');
  console.log(`Found ${projects.rows.length} active projects:`);
  for (const p of projects.rows) {
    console.log(` - ${p.code}: ${p.name} (${p.city}, ${p.state_code}, ${p.country})`);
  }
}

main().catch(console.error);
