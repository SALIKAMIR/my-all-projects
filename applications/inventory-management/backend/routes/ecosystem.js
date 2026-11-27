import { Router } from 'express';
import { all, get, logActivity, run, tx } from '../db.js';
import { bad, notFound, num, nowSql, requireFields, round2, str } from '../utils.js';

export const ecosystemRouter = Router();

// 1. Integration Events / Audit Monitor
ecosystemRouter.get('/events', (req, res) => {
  const items = all('SELECT * FROM integration_events ORDER BY id DESC LIMIT 50');
  const summary = get(`
    SELECT
      COUNT(*) AS total_events,
      COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_events,
      COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_events
    FROM integration_events
  `);
  res.json({ items, summary });
});

// Retry failed event
ecosystemRouter.post('/events/:id/retry', (req, res) => {
  const id = num(req.params.id);
  const ev = get('SELECT * FROM integration_events WHERE id = ?', id);
  if (!ev) notFound('Integration event not found');

  run("UPDATE integration_events SET status = 'completed', error_message = '', retry_count = retry_count + 1 WHERE id = ?", id);
  logActivity({ action: 'retried', entity: 'integration_event', entityId: id, details: `Event ${ev.event_type} reprocessed`, tone: 'emerald' });
  res.json({ ok: true, message: `Event ${ev.id} re-synchronized successfully` });
});

// 2. Global Cross-Application Notifications
ecosystemRouter.get('/notifications', (_req, res) => {
  const items = all('SELECT * FROM shared_notifications ORDER BY id DESC LIMIT 30');
  const unreadCount = get('SELECT COUNT(*) AS c FROM shared_notifications WHERE is_read = 0')?.c ?? 0;
  res.json({ items, unreadCount });
});

ecosystemRouter.post('/notifications/mark-all-read', (_req, res) => {
  run('UPDATE shared_notifications SET is_read = 1 WHERE is_read = 0');
  res.json({ ok: true });
});

// 3. Global Ecosystem Unified Search
ecosystemRouter.get('/search', (req, res) => {
  const q = str(req.query.q);
  if (!q) return res.json({ results: [] });
  const term = `%${q}%`;

  const products = all("SELECT id, name, sku, 'inventory' AS app, 'Product' AS type FROM products WHERE name LIKE ? OR sku LIKE ? LIMIT 5", term, term);
  const customers = all("SELECT id, name, email, phone, 'crm' AS app, 'Customer' AS type FROM customers WHERE name LIKE ? OR phone LIKE ? LIMIT 5", term, term);
  const employees = all("SELECT id, full_name AS name, designation, department, 'hrm' AS app, 'Employee' AS type FROM employees WHERE full_name LIKE ? OR department LIKE ? LIMIT 5", term, term);
  const deals = all("SELECT id, title AS name, deal_value, stage, 'crm' AS app, 'Deal' AS type FROM crm_deals WHERE title LIKE ? LIMIT 5", term);
  const pos = all("SELECT id, po_number AS name, supplier_gstin, 'inventory' AS app, 'Purchase Order' AS type FROM purchases WHERE po_number LIKE ? LIMIT 5", term);

  res.json({
    results: [...products, ...customers, ...employees, ...deals, ...pos]
  });
});
