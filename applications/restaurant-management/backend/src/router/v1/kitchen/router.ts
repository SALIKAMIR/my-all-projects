import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError, forbiddenError, conflictError } from '../../../error-handler.js';
import { KITCHEN_TICKET_STATUS_PENDING, KITCHEN_TICKET_STATUS_IN_PROGRESS, KITCHEN_TICKET_STATUS_READY, KITCHEN_TICKET_STATUS_COMPLETED, KITCHEN_TICKET_STATUS_CANCELLED } from '@esenziat/config';

export function kitchenRouter(): Router {
  const router = Router();

  // Stations
  router.get('/stations', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const stations = await db
        .selectFrom('kitchen_stations')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('is_active', '=', true)
        .where('deleted_at', 'is', null)
        .orderBy('sort_order', 'asc')
        .orderBy('name', 'asc')
        .execute();
      res.json({ items: stations });
    } catch (err) {
      next(err);
    }
  });

  router.post('/stations', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        name: z.string().min(1),
        slug: z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        type: z.string().default('general'),
        description: z.string().optional(),
        color: z.string().optional(),
        sort_order: z.number().int().default(0),
        is_active: z.boolean().default(true),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      const existing = await db
        .selectFrom('kitchen_stations')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('slug', '=', body.slug)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (existing) {
        throw conflictError('A station with this slug already exists in this organization');
      }

      await db
        .insertInto('kitchen_stations')
        .values({
          id,
          organization_id: req.organizationId!,
          name: body.name,
          slug: body.slug,
          type: body.type,
          description: body.description ?? null,
          color: body.color ?? null,
          sort_order: body.sort_order,
          is_active: body.is_active,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        })
        .execute();

      const created = await db
        .selectFrom('kitchen_stations')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Tickets
  router.get('/tickets', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { station_id, status, priority, page = '1', pageSize = '50' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('kitchen_tickets.organization_id'), req.organizationId!),
        db.isNull(db.ref('kitchen_tickets.deleted_at')),
      ];

      if (station_id) conditions.push(db.eq(db.ref('kitchen_tickets.station_id'), String(station_id)));
      if (status) conditions.push(db.eq(db.ref('kitchen_tickets.status'), String(status)));
      if (priority) conditions.push(db.eq(db.ref('kitchen_tickets.priority'), Number(priority)));

      const countRow = await db
        .selectFrom('kitchen_tickets')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('priority', 'desc')
        .orderBy('created_at', 'asc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      // Attach ticket items
      const enriched = await Promise.all(
        rows.map(async (ticket) => {
          const items = await db
            .selectFrom('kitchen_ticket_items')
            .selectAll()
            .where('kitchen_ticket_id', '=', ticket.id)
            .where('deleted_at', 'is', null)
            .execute();
          return { ...ticket, items };
        }),
      );

      res.json({
        items: enriched,
        page: pageNum,
        pageSize: pageSizeNum,
        totalCount,
        hasNextPage: offset + rows.length < totalCount,
      });
    } catch (err) {
      next(err);
    }
  });

  // Active tickets for a station (real-time KDS feed)
  router.get('/tickets/active', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { station_id } = req.query as Record<string, unknown>;

      if (!station_id) {
        throw forbiddenError('station_id is required');
      }

      const tickets = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('station_id', '=', String(station_id))
        .where('deleted_at', 'is', null)
        .where((eb) => eb.and([
          eb.not(db.eq(db.ref('kitchen_tickets.status'), KITCHEN_TICKET_STATUS_COMPLETED)),
          eb.not(db.eq(db.ref('kitchen_tickets.status'), KITCHEN_TICKET_STATUS_CANCELLED)),
        ]))
        .orderBy('priority', 'desc')
        .orderBy('created_at', 'asc')
        .execute();

      const enriched = await Promise.all(
        tickets.map(async (ticket) => {
          const items = await db
            .selectFrom('kitchen_ticket_items')
            .selectAll()
            .where('kitchen_ticket_id', '=', ticket.id)
            .where('deleted_at', 'is', null)
            .execute();
          return { ...ticket, items };
        }),
      );

      res.json({ items: enriched });
    } catch (err) {
      next(err);
    }
  });

  router.get('/tickets/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const ticket = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!ticket || ticket.organization_id !== req.organizationId) {
        throw notFoundError('Kitchen ticket');
      }

      const items = await db
        .selectFrom('kitchen_ticket_items')
        .selectAll()
        .where('kitchen_ticket_id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .orderBy('created_at', 'asc')
        .execute();

      const completionRecords = await db
        .selectFrom('kitchen_completion_records')
        .selectAll()
        .where('kitchen_ticket_id', '=', req.params.id)
        .orderBy('completed_at', 'asc')
        .execute();

      res.json({
        item: { ...ticket, items, completion_records: completionRecords },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/tickets', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        order_id: z.string().uuid(),
        station_id: z.string().uuid(),
        quantity: z.number().int().min(1).default(1),
        priority: z.number().int().default(0),
        notes: z.string().optional(),
        special_instructions: z.string().optional(),
        customer_name: z.string().optional(),
        table_number: z.string().optional(),
        ticket_number: z.string().optional(),
        items: z.array(z.object({
          menu_item_id: z.string().uuid(),
          quantity: z.number().int().min(1),
          unit_price: z.number().min(0),
          price: z.number().min(0),
          variant_id: z.string().uuid().nullable().optional(),
          status: z.string().default('pending'),
          special_instructions: z.string().optional(),
        })).min(1),
        estimated_ready_at: z.string().nullable().optional(),
      }).parse(req.body);

      const db = getDb();
      const ticketId = uuidv4();
      const now = new Date();
      const ticketNumber = body.ticket_number ?? `KT-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;

      // Verify order belongs to org + branch scope
      const order = await db
        .selectFrom('orders')
        .selectAll()
        .where('id', '=', body.order_id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!order) {
        throw notFoundError('Order');
      }
      if (order.organization_id !== req.organizationId) {
        throw forbiddenError('Order does not belong to your organization');
      }

      // Verify station belongs to org
      const station = await db
        .selectFrom('kitchen_stations')
        .selectAll()
        .where('id', '=', body.station_id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!station) {
        throw notFoundError('Kitchen station');
      }

      await db.transaction().execute(async (trx) => {
        await trx
          .insertInto('kitchen_tickets')
          .values({
            id: ticketId,
            order_id: body.order_id,
            organization_id: req.organizationId!,
            branch_id: order.branch_id,
            station_id: body.station_id,
            status: KITCHEN_TICKET_STATUS_PENDING,
            priority: body.priority,
            ticket_number: ticketNumber,
            quantity: body.quantity,
            notes: body.notes ?? null,
            special_instructions: body.special_instructions ?? null,
            customer_name: body.customer_name ?? null,
            table_number: body.table_number ?? null,
            estimated_ready_at: body.estimated_ready_at ? new Date(body.estimated_ready_at) : null,
            created_by: req.userId ?? null,
            created_at: now,
            updated_at: now,
            deleted_at: null,
          })
          .execute();

        for (const item of body.items) {
          await trx
            .insertInto('kitchen_ticket_items')
            .values({
              id: uuidv4(),
              kitchen_ticket_id: ticketId,
              menu_item_id: item.menu_item_id,
              quantity: item.quantity,
              unit_price: item.unit_price,
              price: item.price,
              variant_id: item.variant_id ?? null,
              status: 'pending',
              special_instructions: item.special_instructions ?? null,
              created_at: now,
              updated_at: now,
              deleted_at: null,
            })
            .execute();
        }
      });

      const created = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('id', '=', ticketId)
        .executeTakeFirst();

      res.status(201).json({ item: { ...created, items: body.items } });
    } catch (err) {
      next(err);
    }
  });

  // Ticket item preparation status
  router.patch('/tickets/:ticketId/items/:itemId/status', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        status: z.enum(['pending', 'in_progress', 'ready', 'completed', 'cancelled']),
        notes: z.string().optional(),
      }).parse(req.body);

      const db = getDb();

      const ticket = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('id', '=', req.params.ticketId)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!ticket || ticket.organization_id !== req.organizationId) {
        throw notFoundError('Kitchen ticket');
      }

      const item = await db
        .selectFrom('kitchen_ticket_items')
        .selectAll()
        .where('id', '=', req.params.itemId)
        .where('kitchen_ticket_id', '=', req.params.ticketId)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!item) {
        throw notFoundError('Kitchen ticket item');
      }

      const now = new Date();

      await db
        .updateTable('kitchen_ticket_items')
        .set({
          status: body.status,
          ...(body.status === 'ready' || body.status === 'completed' ? { prepared_at: now, prepared_by: req.userId ?? null } : {}),
          notes: body.notes ?? item.notes,
          updated_at: now,
        })
        .where('id', '=', req.params.itemId)
        .execute();

      // If all items completed/ready, mark ticket ready
      if (body.status === 'ready' || body.status === 'completed') {
        const remaining = await db
          .selectFrom('kitchen_ticket_items')
          .select(db.func.countAll().as('cnt'))
          .where('kitchen_ticket_id', '=', req.params.ticketId)
          .where('deleted_at', 'is', null)
          .where((eb) => eb.and([
            eb.not(db.eq(db.ref('kitchen_ticket_items.status'), 'completed')),
            eb.not(db.eq(db.ref('kitchen_ticket_items.status'), 'ready')),
          ]))
          .executeTakeFirst();

        if (Number(remaining?.cnt ?? 0) === 0) {
          await db
            .updateTable('kitchen_tickets')
            .set({
              status: KITCHEN_TICKET_STATUS_READY,
              updated_at: now,
            })
            .where('id', '=', req.params.ticketId)
            .execute();
        }
      }

      const updatedItem = await db
        .selectFrom('kitchen_ticket_items')
        .selectAll()
        .where('id', '=', req.params.itemId)
        .executeTakeFirst();

      res.json({ item: updatedItem });
    } catch (err) {
      next(err);
    }
  });

  // Start ticket
  router.post('/tickets/:id/start', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();

      const ticket = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!ticket || ticket.organization_id !== req.organizationId) {
        throw notFoundError('Kitchen ticket');
      }

      if (ticket.status !== KITCHEN_TICKET_STATUS_PENDING) {
        throw conflictError('Ticket is not pending');
      }

      const now = new Date();
      await db
        .updateTable('kitchen_tickets')
        .set({
          status: KITCHEN_TICKET_STATUS_IN_PROGRESS,
          started_at: now,
          started_by: req.userId ?? null,
          updated_at: now,
        })
        .where('id', '=', req.params.id)
        .execute();

      const updated = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Complete ticket
  router.post('/tickets/:id/complete', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        notes: z.string().optional(),
        completion_records: z.array(z.object({
          kitchen_ticket_item_id: z.string().uuid(),
          duration_seconds: z.number().int().min(0).optional(),
        })).optional(),
      }).parse(req.body);

      const db = getDb();

      const ticket = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!ticket || ticket.organization_id !== req.organizationId) {
        throw notFoundError('Kitchen ticket');
      }

      const now = new Date();
      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('kitchen_tickets')
          .set({
            status: KITCHEN_TICKET_STATUS_COMPLETED,
            completed_at: now,
            updated_at: now,
          })
          .where('id', '=', req.params.id)
          .execute();

        // Log completion records
        if (body.completion_records && body.completion_records.length > 0) {
          for (const rec of body.completion_records) {
            await trx
              .insertInto('kitchen_completion_records')
              .values({
                id: uuidv4(),
                kitchen_ticket_id: req.params.id,
                kitchen_ticket_item_id: rec.kitchen_ticket_item_id,
                completed_by: req.userId ?? null,
                completed_at: now,
                duration_seconds: rec.duration_seconds ?? null,
                notes: null,
              })
              .execute();
          }
        }
      });

      const updated = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Cancel ticket
  router.post('/tickets/:id/cancel', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        reason: z.string().optional(),
      }).parse(req.body);

      const db = getDb();

      const ticket = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!ticket || ticket.organization_id !== req.organizationId) {
        throw notFoundError('Kitchen ticket');
      }

      if (ticket.status === KITCHEN_TICKET_STATUS_CANCELLED) {
        throw conflictError('Ticket is already cancelled');
      }

      const now = new Date();
      await db
        .updateTable('kitchen_tickets')
        .set({
          status: KITCHEN_TICKET_STATUS_CANCELLED,
          cancelled_at: now,
          notes: body.reason ?? ticket.notes,
          updated_at: now,
        })
        .where('id', '=', req.params.id)
        .execute();

      const updated = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Priority
  router.post('/tickets/:id/priority', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        priority: z.number().int().default(0),
      }).parse(req.body);

      const db = getDb();

      const ticket = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!ticket || ticket.organization_id !== req.organizationId) {
        throw notFoundError('Kitchen ticket');
      }

      const now = new Date();
      await db
        .updateTable('kitchen_tickets')
        .set({
          priority: body.priority,
          updated_at: now,
        })
        .where('id', '=', req.params.id)
        .execute();

      const updated = await db
        .selectFrom('kitchen_tickets')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Preparation time analytics
  router.get('/analytics/preparation-times', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { from, to, station_id, menu_item_id, group_by: group_by_param = 'station_id' } = req.query as Record<string, unknown>;
      const group_by = String(group_by_param);

      const conditions = [
        db.eq(db.ref('kitchen_preparation_time_logs.organization_id'), req.organizationId!),
      ];

      if (from) conditions.push(db.gte(db.ref('kitchen_preparation_time_logs.created_at'), new Date(String(from))));
      if (to) conditions.push(db.lte(db.ref('kitchen_preparation_time_logs.created_at'), new Date(String(to))));
      if (station_id) conditions.push(db.eq(db.ref('kitchen_preparation_time_logs.station_id'), String(station_id)));
      if (menu_item_id) conditions.push(db.eq(db.ref('kitchen_preparation_time_logs.menu_item_id'), String(menu_item_id)));

      const rows = await db
        .selectFrom('kitchen_preparation_time_logs')
        .select([
          db.ref(group_by).as('group_key'),
          db.func.avg(db.ref('kitchen_preparation_time_logs.preparation_time_seconds')).as('avg_seconds'),
          db.func.min(db.ref('kitchen_preparation_time_logs.preparation_time_seconds')).as('min_seconds'),
          db.func.max(db.ref('kitchen_preparation_time_logs.preparation_time_seconds')).as('max_seconds'),
          db.func.count(db.star()).as('count'),
        ])
        .where((eb) => eb.and(conditions))
        .groupBy(db.ref(group_by))
        .orderBy(db.func.avg(db.ref('kitchen_preparation_time_logs.preparation_time_seconds')), 'desc')
        .execute();

      res.json({ items: rows });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
