import { Router } from 'express';
import { db } from '../../db/client.js';
import { requireAuth } from '../../middleware/auth.js';
import { asyncHandler } from '../../lib/errors.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT * FROM notifications WHERE user_id = $1 AND company_id = $2
        ORDER BY read_at NULLS FIRST, created_at DESC LIMIT 60`,
      [req.user!.id, req.companyId],
    );
    const unread = rows.filter((row) => !row.read_at).length;
    res.json({ notifications: rows, unread });
  }),
);

router.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    await db.query('UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2', [
      req.params.id,
      req.user!.id,
    ]);
    res.json({ ok: true });
  }),
);

router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    await db.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [
      req.user!.id,
    ]);
    res.json({ ok: true });
  }),
);

export default router;
