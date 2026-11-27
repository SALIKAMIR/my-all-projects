import { Router } from 'express';
import { all, get, logActivity, run } from '../db.js';
import { notFound, num, requireFields, round2, str } from '../utils.js';

export const suppliersRouter = Router();

suppliersRouter.get('/', (req, res) => {
  const q = str(req.query.q);
  const params = [];
  let where = '';
  if (q) {
    where = 'WHERE s.name LIKE ? OR s.contact_name LIKE ? OR s.email LIKE ?';
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const items = all(
    `SELECT s.*,
       (SELECT COUNT(*) FROM products p WHERE p.supplier_id = s.id) AS product_count,
       (SELECT COALESCE(SUM(p.stock * p.cost_price), 0) FROM products p WHERE p.supplier_id = s.id) AS stock_value,
       (SELECT COUNT(*) FROM purchases po WHERE po.supplier_id = s.id) AS order_count,
       (SELECT COALESCE(SUM(po.total), 0) FROM purchases po WHERE po.supplier_id = s.id AND po.status = 'received') AS spend,
       (SELECT COALESCE(SUM(CASE WHEN p.stock <= p.reorder_level THEN 1 ELSE 0 END), 0) FROM products p WHERE p.supplier_id = s.id) AS attention_count
     FROM suppliers s ${where}
     ORDER BY s.name ASC`,
    ...params,
  ).map((s) => ({ ...s, stock_value: round2(s.stock_value), spend: round2(s.spend) }));

  res.json({ items, total: items.length });
});

suppliersRouter.get('/:id', (req, res) => {
  const supplier = get('SELECT * FROM suppliers WHERE id = ?', num(req.params.id));
  if (!supplier) notFound('Supplier not found');
  const products = all(
    `SELECT id, sku, name, stock, reorder_level, cost_price, sell_price, emoji FROM products WHERE supplier_id = ? ORDER BY name`,
    supplier.id,
  );
  const purchases = all(
    'SELECT * FROM purchases WHERE supplier_id = ? ORDER BY created_at DESC LIMIT 10',
    supplier.id,
  );
  res.json({ ...supplier, products, purchases });
});

suppliersRouter.post('/', (req, res) => {
  const body = req.body ?? {};
  requireFields(body, ['name']);
  const result = run(
    'INSERT INTO suppliers (name, contact_name, email, phone, address, pincode, state, gstin, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    str(body.name),
    str(body.contact_name),
    str(body.email),
    str(body.phone),
    str(body.address),
    str(body.pincode),
    str(body.state),
    str(body.gstin),
    str(body.notes),
  );
  logActivity({
    action: 'created',
    entity: 'supplier',
    entityId: result.lastId,
    details: `${str(body.name)} added to supplier network`,
    tone: 'magenta',
  });
  res.status(201).json(get('SELECT * FROM suppliers WHERE id = ?', result.lastId));
});

suppliersRouter.put('/:id', (req, res) => {
  const id = num(req.params.id);
  const current = get('SELECT * FROM suppliers WHERE id = ?', id);
  if (!current) notFound('Supplier not found');
  const body = req.body ?? {};
  run(
    'UPDATE suppliers SET name = ?, contact_name = ?, email = ?, phone = ?, address = ?, pincode = ?, state = ?, gstin = ?, notes = ? WHERE id = ?',
    str(body.name, current.name),
    str(body.contact_name, current.contact_name),
    str(body.email, current.email),
    str(body.phone, current.phone),
    str(body.address, current.address),
    str(body.pincode, current.pincode || ''),
    str(body.state, current.state || ''),
    str(body.gstin, current.gstin || ''),
    str(body.notes, current.notes),
    id,
  );
  logActivity({ action: 'updated', entity: 'supplier', entityId: id, details: `${str(body.name, current.name)} profile updated`, tone: 'blue' });
  res.json(get('SELECT * FROM suppliers WHERE id = ?', id));
});

suppliersRouter.delete('/:id', (req, res) => {
  const id = num(req.params.id);
  const supplier = get('SELECT * FROM suppliers WHERE id = ?', id);
  if (!supplier) notFound('Supplier not found');
  run('DELETE FROM suppliers WHERE id = ?', id);
  logActivity({ action: 'deleted', entity: 'supplier', entityId: id, details: `${supplier.name} removed from network`, tone: 'rose' });
  res.json({ ok: true });
});
