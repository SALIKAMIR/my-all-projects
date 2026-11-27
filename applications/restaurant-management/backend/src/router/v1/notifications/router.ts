import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError } from '../../../error-handler.js';

export function notificationsRouter(): Router {
  const router = Router();

  router.get('/notifications', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { type, status, page = '1', pageSize = '25' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 25));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('notifications.organization_id'), req.organizationId!),
        db.isNull(db.ref('notifications.deleted_at')),
      ];

      if (type) conditions.push(db.eq(db.ref('notifications.type'), String(type)));
      if (status) conditions.push(db.eq(db.ref('notifications.status'), String(status)));

      const countRow = await db
        .selectFrom('notifications')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('notifications')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('created_at', 'desc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      res.json({
        items: rows,
        page: pageNum,
        pageSize: pageSizeNum,
        totalCount,
        hasNextPage: offset + rows.length < totalCount,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        type: z.enum(['order_confirmation', 'order_status', 'reservation_reminder', 'payment_confirmation', 'refund', 'promotion', 'feedback_request', 'internal', 'vendor', 'delivery_status']),
        channel: z.enum(['email', 'sms', 'whatsapp', 'internal', 'push']),
        recipient_type: z.enum(['customer', 'staff', 'vendor', 'internal']),
        recipient_id: z.string().uuid(),
        template_id: z.string().optional(),
        subject: z.string().optional(),
        body: z.string().min(1),
        metadata: z.record(z.string(), z.unknown()).optional(),
        scheduled_for: z.string().nullable().optional(),
        provider_priority: z.array(z.enum(['email', 'sms', 'whatsapp'])).optional(),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      const notification = await db
        .insertInto('notifications')
        .values({
          id,
          organization_id: req.organizationId!,
          type: body.type,
          channel: body.channel,
          recipient_type: body.recipient_type,
          recipient_id: body.recipient_id,
          template_id: body.template_id ?? null,
          subject: body.subject ?? null,
          body: body.body,
          metadata: body.metadata ?? null,
          scheduled_for: body.scheduled_for ? new Date(body.scheduled_for) : null,
          provider_priority: body.provider_priority ?? null,
          status: body.scheduled_for ? 'scheduled' : 'queued',
          created_by: req.userId ?? null,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        })
        .returningAll()
        .executeTakeFirst();

      res.status(201).json({ item: notification });
    } catch (err) {
      next(err);
    }
  });

  router.get('/notifications/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const notification = await db
        .selectFrom('notifications')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!notification) throw notFoundError('Notification');

      const deliveryLogs = await db
        .selectFrom('notification_delivery_logs')
        .selectAll()
        .where('notification_id', '=', req.params.id)
        .orderBy('attempted_at', 'desc')
        .execute();

      res.json({ item: { ...notification, delivery_logs: deliveryLogs } });
    } catch (err) {
      next(err);
    }
  });

  router.get('/notification-templates', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { channel, type, page = '1', pageSize = '25' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 25));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('notification_templates.organization_id'), req.organizationId!),
        db.isNull(db.ref('notification_templates.deleted_at')),
      ];

      if (channel) conditions.push(db.eq(db.ref('notification_templates.channel'), String(channel)));
      if (type) conditions.push(db.eq(db.ref('notification_templates.type'), String(type)));

      const countRow = await db
        .selectFrom('notification_templates')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('notification_templates')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('name', 'asc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      res.json({
        items: rows,
        page: pageNum,
        pageSize: pageSizeNum,
        totalCount,
        hasNextPage: offset + rows.length < totalCount,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/notification-templates', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        name: z.string().min(1),
        channel: z.enum(['email', 'sms', 'whatsapp', 'push', 'internal']),
        type: z.string().min(1),
        subject: z.string().optional(),
        body: z.string().min(1),
        variables: z.record(z.string(), z.string()).optional(),
        is_default: z.boolean().default(false),
        status: z.enum(['active', 'draft', 'archived']).default('active'),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      const existing = await db
        .selectFrom('notification_templates')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('channel', '=', body.channel)
        .where('type', '=', body.type)
        .where('is_default', '=', true)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (existing && body.is_default) {
        await db
          .updateTable('notification_templates')
          .set({ is_default: false, updated_at: now })
          .where('id', '=', existing.id)
          .execute();
      }

      const created = await db
        .insertInto('notification_templates')
        .values({
          id,
          organization_id: req.organizationId!,
          name: body.name,
          channel: body.channel,
          type: body.type,
          subject: body.subject ?? null,
          body: body.body,
          variables: body.variables ?? null,
          is_default: body.is_default,
          status: body.status,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        })
        .returningAll()
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
