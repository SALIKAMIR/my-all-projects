import { Router } from 'express';
import { all, get, logActivity, run } from '../db.js';
import { bad, notFound, num, nowSql, requireFields, round2, str } from '../utils.js';

export const manufacturingRouter = Router();

manufacturingRouter.get('/', (_req, res) => {
  const items = all(`
    SELECT m.*, s.name AS supplier_name
    FROM raw_materials m
    LEFT JOIN suppliers s ON s.id = m.supplier_id
    ORDER BY m.name ASC
  `);

  const usageHistory = all(`
    SELECT u.*, m.name AS material_name, m.unit, p.name AS product_name
    FROM raw_material_usage u
    JOIN raw_materials m ON m.id = u.material_id
    LEFT JOIN products p ON p.id = u.product_id
    ORDER BY u.recorded_at DESC LIMIT 20
  `);

  const summary = get(`
    SELECT
      COUNT(*) AS total_materials,
      COALESCE(SUM(current_stock * cost_per_unit), 0) AS total_valuation,
      COALESCE(SUM(CASE WHEN current_stock <= reorder_level THEN 1 ELSE 0 END), 0) AS low_materials
    FROM raw_materials
  `);

  res.json({ items, usageHistory, summary: { ...summary, total_valuation: round2(summary.total_valuation) } });
});

manufacturingRouter.post('/', (req, res) => {
  const b = req.body || {};
  requireFields(b, ['material_code', 'name']);
  const code = str(b.material_code).toUpperCase();

  const result = run(
    `INSERT INTO raw_materials (material_code, name, category, unit, current_stock, reorder_level, cost_per_unit, supplier_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    code,
    str(b.name),
    str(b.category, 'Fabric'),
    str(b.unit, 'meter'),
    round2(num(b.current_stock, 0)),
    round2(num(b.reorder_level, 10)),
    round2(num(b.cost_per_unit, 0)),
    b.supplier_id ? num(b.supplier_id) : null
  );

  res.status(201).json(get('SELECT * FROM raw_materials WHERE id = ?', result.lastId));
});

manufacturingRouter.post('/consume', (req, res) => {
  const b = req.body || {};
  requireFields(b, ['material_id', 'quantity_used']);
  const matId = num(b.material_id);
  const qty = round2(num(b.quantity_used));
  const mat = get('SELECT * FROM raw_materials WHERE id = ?', matId);
  if (!mat) notFound('Material not found');
  if (qty > mat.current_stock) bad(`Only ${mat.current_stock} ${mat.unit} in stock`);

  run('UPDATE raw_materials SET current_stock = current_stock - ? WHERE id = ?', qty, matId);
  const usage = run(
    `INSERT INTO raw_material_usage (material_id, product_id, quantity_used, wastage_qty, reason, reference)
     VALUES (?, ?, ?, ?, ?, ?)`,
    matId,
    b.product_id ? num(b.product_id) : null,
    qty,
    round2(num(b.wastage_qty, 0)),
    str(b.reason, 'Production consumption'),
    str(b.reference)
  );

  logActivity({
    action: 'consumed',
    entity: 'raw_material',
    entityId: matId,
    details: `${qty} ${mat.unit} of ${mat.name} issued for production`,
    tone: 'amber'
  });

  res.status(201).json({ ok: true, usageId: usage.lastId });
});
