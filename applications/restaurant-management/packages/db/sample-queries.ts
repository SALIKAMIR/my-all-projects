import { Client } from 'pg';

const c = new Client({
  connectionString: process.env.ESENZIAT_DATABASE_URL,
  connectionTimeoutMillis: 5000,
});

async function main() {
  await c.connect();

  console.log('--- kysely_migration ---');
  const km = await c.query('select * from kysely_migration order by name');
  for (const r of km.rows) {
    console.log(r.name, '|', r.timestamp);
  }

  console.log('--- platform_tenants (count) ---');
  const pt = await c.query('select count(*) as cnt from platform_tenants');
  console.log('platform_tenants rows:', pt.rows[0].cnt);

  console.log('--- organizations (count) ---');
  const org = await c.query('select count(*) as cnt from organizations');
  console.log('organizations rows:', org.rows[0].cnt);

  console.log('--- branches (count) ---');
  const br = await c.query('select count(*) as cnt from branches');
  console.log('branches rows:', br.rows[0].cnt);

  console.log('--- users (count) ---');
  const u = await c.query('select count(*) as cnt from users');
  console.log('users rows:', u.rows[0].cnt);

  await c.end();
}

main().catch((e) => {
  console.error('sample queries failed:', e.message);
  process.exit(1);
});
