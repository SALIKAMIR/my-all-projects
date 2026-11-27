import { Router } from 'express';
import { all, get, logActivity, run } from '../db.js';
import { bad, notFound, num, nowSql, requireFields, round2, str } from '../utils.js';

export const organizationRouter = Router();

// 1. Company Profile
organizationRouter.get('/profile', (_req, res) => {
  let profile = get('SELECT * FROM company_profile LIMIT 1');
  if (!profile) {
    run(`INSERT INTO company_profile (legal_name, trading_name, brand_name) VALUES ('ESSENZIAT Retail Pvt Ltd', 'ESSENZIAT Retail OS', 'ESSENZIAT')`);
    profile = get('SELECT * FROM company_profile LIMIT 1');
  }
  const owners = all('SELECT * FROM company_owners ORDER BY id ASC');
  const employeeCount = get("SELECT COUNT(*) AS c FROM employees WHERE status = 'active'")?.c ?? 0;
  const deptCount = get("SELECT COUNT(DISTINCT department) AS c FROM employees WHERE department <> ''")?.c ?? 0;

  res.json({ profile, owners, stats: { employeeCount, deptCount } });
});

organizationRouter.put('/profile', (req, res) => {
  const b = req.body || {};
  let current = get('SELECT id FROM company_profile LIMIT 1');
  if (!current) {
    run(`INSERT INTO company_profile (legal_name) VALUES ('ESSENZIAT Retail Pvt Ltd')`);
    current = get('SELECT id FROM company_profile LIMIT 1');
  }

  run(
    `UPDATE company_profile SET
      legal_name = ?, trading_name = ?, brand_name = ?, description = ?, business_category = ?,
      industry = ?, business_type = ?, est_date = ?, reg_number = ?, gstin = ?, pan = ?, cin = ?,
      udyam = ?, registered_address = ?, operating_address = ?, country = ?, state = ?, city = ?,
      postal_code = ?, contact_number = ?, business_email = ?, website = ?, currency = ?,
      timezone = ?, financial_year = ?, updated_at = ?
     WHERE id = ?`,
    str(b.legal_name, 'ESSENZIAT Retail Pvt Ltd'),
    str(b.trading_name, 'ESSENZIAT Retail OS'),
    str(b.brand_name, 'ESSENZIAT'),
    str(b.description),
    str(b.business_category),
    str(b.industry),
    str(b.business_type),
    str(b.est_date),
    str(b.reg_number),
    str(b.gstin).toUpperCase(),
    str(b.pan).toUpperCase(),
    str(b.cin).toUpperCase(),
    str(b.udyam).toUpperCase(),
    str(b.registered_address),
    str(b.operating_address),
    str(b.country, 'India'),
    str(b.state),
    str(b.city),
    str(b.postal_code),
    str(b.contact_number),
    str(b.business_email),
    str(b.website),
    str(b.currency, 'INR'),
    str(b.timezone, 'Asia/Kolkata'),
    str(b.financial_year, 'Apr - Mar'),
    nowSql(),
    current.id
  );

  logActivity({ action: 'updated', entity: 'company_profile', entityId: current.id, details: 'Company profile updated', tone: 'cyan' });
  res.json(get('SELECT * FROM company_profile WHERE id = ?', current.id));
});

// 2. Owners / Founders
organizationRouter.get('/owners', (_req, res) => {
  const items = all('SELECT * FROM company_owners ORDER BY id ASC');
  res.json({ items });
});

organizationRouter.post('/owners', (req, res) => {
  const b = req.body || {};
  requireFields(b, ['full_name']);
  const result = run(
    `INSERT INTO company_owners (full_name, designation, ownership_pct, email, phone, address, appointment_date, responsibilities, is_signatory)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    str(b.full_name),
    str(b.designation, 'Co-Founder'),
    round2(num(b.ownership_pct, 0)),
    str(b.email),
    str(b.phone),
    str(b.address),
    str(b.appointment_date, nowSql().slice(0, 10)),
    str(b.responsibilities),
    b.is_signatory ? 1 : 0
  );
  res.status(201).json(get('SELECT * FROM company_owners WHERE id = ?', result.lastId));
});

organizationRouter.delete('/owners/:id', (req, res) => {
  const id = num(req.params.id);
  run('DELETE FROM company_owners WHERE id = ?', id);
  res.json({ ok: true });
});

// 3. Employee Directory
organizationRouter.get('/employees', (req, res) => {
  const q = str(req.query.q);
  const department = str(req.query.department);
  const params = [];
  const where = ['1=1'];

  if (q) {
    where.push('(full_name LIKE ? OR emp_id LIKE ? OR email LIKE ? OR designation LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (department) {
    where.push('department = ?');
    params.push(department);
  }

  const items = all(`SELECT * FROM employees WHERE ${where.join(' AND ')} ORDER BY id DESC`, ...params);
  const departments = all('SELECT DISTINCT department FROM employees WHERE department <> ""');
  res.json({ items, departments: departments.map(d => d.department) });
});

organizationRouter.post('/employees', (req, res) => {
  const b = req.body || {};
  requireFields(b, ['full_name', 'designation']);

  const nextId = (get('SELECT COALESCE(MAX(id), 0) AS m FROM employees').m || 0) + 101;
  const empId = str(b.emp_id) || `EMP-${nextId}`;

  const result = run(
    `INSERT INTO employees (emp_id, full_name, email, phone, designation, department, branch, status, joining_date, work_location, assigned_role, salary)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    empId,
    str(b.full_name),
    str(b.email),
    str(b.phone),
    str(b.designation),
    str(b.department, 'Operations'),
    str(b.branch, 'Main Store'),
    str(b.status, 'active'),
    str(b.joining_date, nowSql().slice(0, 10)),
    str(b.work_location, 'Headquarters'),
    str(b.assigned_role, 'staff'),
    round2(num(b.salary, 0))
  );

  logActivity({ action: 'created', entity: 'employee', entityId: result.lastId, details: `Employee ${b.full_name} (${empId}) added`, tone: 'emerald' });
  res.status(201).json(get('SELECT * FROM employees WHERE id = ?', result.lastId));
});

organizationRouter.put('/employees/:id', (req, res) => {
  const id = num(req.params.id);
  const current = get('SELECT * FROM employees WHERE id = ?', id);
  if (!current) notFound('Employee not found');
  const b = req.body || {};

  run(
    `UPDATE employees SET
      full_name = ?, email = ?, phone = ?, designation = ?, department = ?, branch = ?,
      status = ?, work_location = ?, assigned_role = ?, salary = ?
     WHERE id = ?`,
    str(b.full_name, current.full_name),
    str(b.email, current.email),
    str(b.phone, current.phone),
    str(b.designation, current.designation),
    str(b.department, current.department),
    str(b.branch, current.branch),
    str(b.status, current.status),
    str(b.work_location, current.work_location),
    str(b.assigned_role, current.assigned_role),
    round2(num(b.salary, current.salary)),
    id
  );

  res.json(get('SELECT * FROM employees WHERE id = ?', id));
});

organizationRouter.delete('/employees/:id', (req, res) => {
  const id = num(req.params.id);
  run('DELETE FROM employees WHERE id = ?', id);
  res.json({ ok: true });
});
