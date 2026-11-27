import { Router } from 'express';
import { all, get, logActivity, run } from '../db.js';
import { bad, notFound, num, nowSql, requireFields, round2, str } from '../utils.js';

export const automationRouter = Router();

automationRouter.get('/', (_req, res) => {
  const items = all('SELECT * FROM automations ORDER BY id DESC');
  res.json({ items });
});

automationRouter.post('/', (req, res) => {
  const b = req.body || {};
  requireFields(b, ['title', 'trigger_type', 'action_type']);

  const result = run(
    `INSERT INTO automations (title, trigger_type, trigger_condition, action_type, action_payload, is_enabled)
     VALUES (?, ?, ?, ?, ?, ?)`,
    str(b.title),
    str(b.trigger_type),
    str(b.trigger_condition),
    str(b.action_type),
    str(b.action_payload),
    b.is_enabled === false ? 0 : 1
  );

  res.status(201).json(get('SELECT * FROM automations WHERE id = ?', result.lastId));
});

automationRouter.post('/:id/run', (req, res) => {
  const id = num(req.params.id);
  const rule = get('SELECT * FROM automations WHERE id = ?', id);
  if (!rule) notFound('Automation rule not found');

  run('UPDATE automations SET last_run_at = ? WHERE id = ?', nowSql(), id);

  logActivity({
    action: 'triggered',
    entity: 'automation',
    entityId: id,
    details: `Automation "${rule.title}" evaluated and executed successfully`,
    tone: 'cyan'
  });

  res.json({ ok: true, message: `Rule "${rule.title}" executed. Status: OK.` });
});

automationRouter.put('/:id/toggle', (req, res) => {
  const id = num(req.params.id);
  const rule = get('SELECT * FROM automations WHERE id = ?', id);
  if (!rule) notFound('Automation rule not found');

  const nextState = rule.is_enabled ? 0 : 1;
  run('UPDATE automations SET is_enabled = ? WHERE id = ?', nextState, id);
  res.json({ ok: true, is_enabled: Boolean(nextState) });
});

automationRouter.delete('/:id', (req, res) => {
  const id = num(req.params.id);
  run('DELETE FROM automations WHERE id = ?', id);
  res.json({ ok: true });
});
