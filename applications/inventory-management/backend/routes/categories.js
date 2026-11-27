import { Router } from 'express';
import { all, get, logActivity, run } from '../db.js';
import { bad, notFound, num, requireFields, str } from '../utils.js';

export const categoriesRouter = Router();

categoriesRouter.get('/', (_req, res) => {
  const items = all(
    `SELECT c.*,
       (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count,
       (SELECT COALESCE(SUM(p.stock), 0) FROM products p WHERE p.category_id = c.id) AS units,
       (SELECT COALESCE(SUM(p.stock * p.cost_price), 0) FROM products p WHERE p.category_id = c.id) AS value
     FROM categories c ORDER BY c.name ASC`,
  );
  res.json({ items });
});

categoriesRouter.post('/', (req, res) => {
  const body = req.body ?? {};
  requireFields(body, ['name']);
  const name = str(body.name);
  if (get('SELECT id FROM categories WHERE name = ?', name)) bad(`Category ${name} already exists`);
  const result = run(
    'INSERT INTO categories (name, color, icon) VALUES (?, ?, ?)',
    name,
    str(body.color, '#22d3ee'),
    str(body.icon, 'box'),
  );
  logActivity({ action: 'created', entity: 'category', entityId: result.lastId, details: `Category ${name} created`, tone: 'cyan' });
  res.status(201).json(get('SELECT * FROM categories WHERE id = ?', result.lastId));
});

categoriesRouter.put('/:id', (req, res) => {
  const id = num(req.params.id);
  const current = get('SELECT * FROM categories WHERE id = ?', id);
  if (!current) notFound('Category not found');
  run(
    'UPDATE categories SET name = ?, color = ?, icon = ? WHERE id = ?',
    str(req.body?.name, current.name),
    str(req.body?.color, current.color),
    str(req.body?.icon, current.icon),
    id,
  );
  res.json(get('SELECT * FROM categories WHERE id = ?', id));
});

categoriesRouter.delete('/:id', (req, res) => {
  const id = num(req.params.id);
  const category = get('SELECT * FROM categories WHERE id = ?', id);
  if (!category) notFound('Category not found');
  run('DELETE FROM categories WHERE id = ?', id);
  res.json({ ok: true });
});
