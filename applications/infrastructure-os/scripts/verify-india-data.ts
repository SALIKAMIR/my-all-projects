import { initDb, db } from '../backend/db/client.js';

async function main() {
  await initDb();
  const projects = await db.query<{
    code: string; name: string; contract_value: string; approved_budget: string; city: string; state_code: string;
  }>('SELECT code, name, contract_value, approved_budget, city, state_code FROM projects ORDER BY code');
  for (const p of projects.rows) {
    const boq = await db.query<{ subtotal: string; count: string }>(
      'SELECT COALESCE(SUM(amount),0)::text AS subtotal, COUNT(*)::text AS count FROM boq_items WHERE project_id = (SELECT id FROM projects WHERE code = $1)',
      [p.code],
    );
    const finance = await db.query<{ exp: string; inv: string; paid: string; pay: string }>(
      `SELECT
         COALESCE((SELECT SUM(amount) FROM expenses WHERE project_id = pr.id),0)::text AS exp,
         COALESCE((SELECT SUM(amount) FROM invoices WHERE project_id = pr.id AND direction='receivable'),0)::text AS inv,
         COALESCE((SELECT SUM(amount_paid) FROM invoices WHERE project_id = pr.id AND direction='receivable'),0)::text AS paid,
         COALESCE((SELECT SUM(amount) FROM payments WHERE invoice_id IN (SELECT id FROM invoices WHERE project_id = pr.id)),0)::text AS pay
       FROM projects pr WHERE pr.code = $1`,
      [p.code],
    );
    const f = finance.rows[0];
    console.log(
      p.code,
      p.city,
      p.state_code,
      'contract ₹' + Math.round(Number(p.contract_value)).toLocaleString('en-IN'),
      'budget ₹' + Math.round(Number(p.approved_budget)).toLocaleString('en-IN'),
      `boq lines ${boq.rows[0].count} ₹${Math.round(Number(boq.rows[0].subtotal)).toLocaleString('en-IN')}`,
      `exp ₹${Math.round(Number(f.exp)).toLocaleString('en-IN')}`,
      `inv ₹${Math.round(Number(f.inv)).toLocaleString('en-IN')}`,
      `paid ₹${Math.round(Number(f.paid)).toLocaleString('en-IN')}`,
      `payments ₹${Math.round(Number(f.pay)).toLocaleString('en-IN')}`,
    );
  }
  const company = await db.query('SELECT name, currency, timezone, city, gstin, country FROM companies');
  console.log(company.rows);
}

main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
