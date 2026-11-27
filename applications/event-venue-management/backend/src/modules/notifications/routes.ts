import { Router } from 'express';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth } from '../../middleware/auth.js';
import { asyncHandler, parsePagination } from '../../utils/http.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const where = {
      orgId: ctx.orgId,
      userId: ctx.userId,
      ...(req.query.unread === 'true' ? { readAt: null } : {}),
      ...(req.query.type ? { type: String(req.query.type) as never } : {}),
    };
    const [items, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({ where, skip, take, orderBy: { createdAt: 'desc' } }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { orgId: ctx.orgId, userId: ctx.userId, readAt: null } }),
    ]);
    res.json({ items, total, unreadCount, page, pageSize });
  }),
);

notificationsRouter.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    await prisma.notification.updateMany({
      where: { orgId: ctx.orgId, userId: ctx.userId, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ ok: true });
  }),
);

notificationsRouter.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const notification = await prisma.notification.findFirst({
      where: { id: req.params.id, orgId: ctx.orgId, userId: ctx.userId },
    });
    if (!notification) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notification not found' } });
    const updated = await prisma.notification.update({ where: { id: notification.id }, data: { readAt: new Date() } });
    res.json({ notification: updated });
  }),
);

notificationsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    await prisma.notification.deleteMany({ where: { id: req.params.id, orgId: ctx.orgId, userId: ctx.userId } });
    res.json({ ok: true });
  }),
);
