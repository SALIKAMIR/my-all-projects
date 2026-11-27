import { Router } from 'express';
import { all, get, logActivity, run } from '../db.js';
import { bad, notFound, num, nowSql, requireFields, round2, str } from '../utils.js';

export const expensesRouter = Router();

expensesRouter.get('/', (req, res) => {
  const q = str(req.query.q);
  const category = str(req.query.category);
  const params = [];
  const where = ['1=1'];

  if (q) {
    where.push('(title LIKE ? OR reference LIKE ? OR description LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (category) {
    where.push('category = ?');
    params.push(category);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const items = all(`SELECT * FROM expenses ${whereSql} ORDER BY expense_date DESC, id DESC LIMIT 200`, ...params);
  const summary = get(`
    SELECT
      COALESCE(SUM(amount), 0) AS total_expenses,
      COALESCE(SUM(CASE WHEN expense_date >= date('now', 'start of month') THEN amount ELSE 0 END), 0) AS this_month,
      COUNT(*) AS total_count
    FROM expenses
  `);

  res.json({ items, summary });
});

expensesRouter.post('/', (req, res) => {
  const body = req.body ?? {};
  requireFields(body, ['category', 'title', 'amount']);

  const amount = round2(num(body.amount));
  if (amount <= 0) bad('Amount must be greater than zero');

  const expenseDate = str(body.expense_date) || nowSql().slice(0, 10);
  const result = run(
    `INSERT INTO expenses (category, title, amount, expense_date, payment_method, reference, description)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    str(body.category),
    str(body.title),
    amount,
    expenseDate,
    str(body.payment_method, 'cash'),
    str(body.reference),
    str(body.description),
  );

  logActivity({
    action: 'created',
    entity: 'expense',
    entityId: result.lastId,
    details: `Expense "${body.title}" (${body.category}) recorded — ₹${amount.toLocaleString('en-IN')}`,
    tone: 'rose',
  });

  res.status(201).json(get('SELECT * FROM expenses WHERE id = ?', result.lastId));
});

expensesRouter.delete('/:id', (req, res) => {
  const id = num(req.params.id);
  const expense = get('SELECT * FROM expenses WHERE id = ?', id);
  if (!expense) notFound('Expense not found');
  run('DELETE FROM expenses WHERE id = ?', id);
  logActivity({
    action: 'deleted',
    entity: 'expense',
    entityId: id,
    details: `Expense "${expense.title}" removed`,
    tone: 'rose',
  });
  res.json({ ok: true });
});
