import { Router } from 'express';
import { all, get } from '../db.js';
import { clamp, num, str } from '../utils.js';

export const activityRouter = Router();

activityRouter.get('/', (req, res) => {
  const limit = clamp(num(req.query.limit, 40), 1, 200);
  res.json({ items: all('SELECT * FROM activity ORDER BY created_at DESC, id DESC LIMIT ?', limit) });
});

// Universal Audit Log Timeline Endpoint
activityRouter.get('/audit', (req, res) => {
  const limit = clamp(num(req.query.limit, 50), 1, 300);
  const entityType = str(req.query.entity_type);
  const eventType = str(req.query.event_type);

  const where = ['1=1'];
  const params = [];
  if (entityType) {
    where.push('entity_type = ?');
    params.push(entityType);
  }
  if (eventType) {
    where.push('event_type = ?');
    params.push(eventType);
  }

  const items = all(
    `SELECT * FROM universal_audit_logs
     WHERE ${where.join(' AND ')}
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    ...params,
    limit
  );

  const summary = get(
    `SELECT
       COUNT(*) AS total_logs,
       COUNT(DISTINCT entity_type) AS distinct_entities,
       COUNT(DISTINCT actor) AS distinct_actors
     FROM universal_audit_logs`
  );

  res.json({ items, summary });
});
