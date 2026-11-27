import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { AuthenticatedRequest } from '../../middlewares/auth-session.js';
import { notFoundError, badRequestError, conflictError } from '../../error-handler.js';

// Schemas
export const createAreaSchema = z.object({
  name: z.string().min(1),
  code: z.string().optional(),
  description: z.string().optional(),
  floor_plan_data: z.record(z.unknown()).optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().optional(),
});

export const updateAreaSchema = createAreaSchema.partial();

export const createTableSchema = z.object({
  table_number: z.string().min(1),
  name: z.string().optional(),
  area_id: z.string().optional(),
  capacity: z.number().int().min(1).default(4),
  min_capacity: z.number().int().min(1).default(1),
  shape: z.enum(['round', 'rectangle', 'square', 'booth', 'bar']).default('rectangle'),
  status: z.enum(['available', 'occupied', 'reserved', 'cleaning', 'out_of_service']).default('available'),
  position_x: z.number().default(0),
  position_y: z.number().default(0),
  position_z: z.number().default(0),
  rotation: z.number().default(0),
  dimensions: z.record(z.unknown()).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const updateTableSchema = createTableSchema.partial();

export const transferTableSchema = z.object({
  target_table_id: z.string().min(1),
  reason: z.string().optional(),
});

export function tablesRouter(): Router {
  const router = Router();

  // -------------------------------------------------------------
  // DINING AREAS
  // -------------------------------------------------------------
  router.get('/areas', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const branchId = (req.query.branch_id as string) || req.branchId;
      if (!branchId) throw badRequestError('branch_id is required');

      const areas = await db
        .selectFrom('dining_areas')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('branch_id', '=', branchId)
        .where('deleted_at', 'is', null)
        .orderBy('sort_order', 'asc')
        .orderBy('name', 'asc')
        .execute();

      res.json({ success: true, data: areas });
    } catch (err) {
      next(err);
    }
  });

  router.post('/areas', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const branchId = (req.query.branch_id as string) || req.branchId;
      if (!branchId) throw badRequestError('branch_id is required');

      const body = createAreaSchema.parse(req.body);
      const id = uuidv4();

      await db
        .insertInto('dining_areas')
        .values({
          id,
          organization_id: req.organizationId!,
          branch_id: branchId,
          name: body.name,
          code: body.code ?? null,
          description: body.description ?? null,
          floor_plan_data: body.floor_plan_data ? JSON.stringify(body.floor_plan_data) : null,
          is_active: body.is_active ?? true,
          sort_order: body.sort_order ?? 0,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute();

      const created = await db
        .selectFrom('dining_areas')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/areas/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const body = updateAreaSchema.parse(req.body);

      const existing = await db
        .selectFrom('dining_areas')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!existing) throw notFoundError('Area not found');

      const updateData: Record<string, unknown> = { updated_at: new Date() };
      if (body.name !== undefined) updateData.name = body.name;
      if (body.code !== undefined) updateData.code = body.code;
      if (body.description !== undefined) updateData.description = body.description;
      if (body.floor_plan_data !== undefined) updateData.floor_plan_data = JSON.stringify(body.floor_plan_data);
      if (body.is_active !== undefined) updateData.is_active = body.is_active;
      if (body.sort_order !== undefined) updateData.sort_order = body.sort_order;

      await db
        .updateTable('dining_areas')
        .set(updateData)
        .where('id', '=', req.params.id)
        .execute();

      const updated = await db
        .selectFrom('dining_areas')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/areas/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      await db
        .updateTable('dining_areas')
        .set({ deleted_at: new Date(), updated_at: new Date() })
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .execute();

      res.json({ success: true, message: 'Area deleted successfully' });
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------
  // RESTAURANT TABLES (2D & 3D Floor Plan Ready)
  // -------------------------------------------------------------
  router.get('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const branchId = (req.query.branch_id as string) || req.branchId;
      if (!branchId) throw badRequestError('branch_id is required');

      let query = db
        .selectFrom('restaurant_tables')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('branch_id', '=', branchId)
        .where('deleted_at', 'is', null);

      if (req.query.area_id) {
        query = query.where('area_id', '=', String(req.query.area_id));
      }
      if (req.query.status) {
        query = query.where('status', '=', String(req.query.status));
      }

      const tables = await query.orderBy('table_number', 'asc').execute();

      res.json({
        success: true,
        data: tables,
        meta: {
          count: tables.length,
          floor_plan_dimensions: { unit: 'meters', scale: 1 },
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const table = await db
        .selectFrom('restaurant_tables')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!table) throw notFoundError('Table not found');

      // Active session check
      const activeSession = await db
        .selectFrom('table_sessions')
        .selectAll()
        .where('table_id', '=', table.id)
        .where('ended_at', 'is', null)
        .executeTakeFirst();

      res.json({
        success: true,
        data: {
          ...table,
          session: activeSession ?? null,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const branchId = (req.query.branch_id as string) || req.branchId;
      if (!branchId) throw badRequestError('branch_id is required');

      const body = createTableSchema.parse(req.body);

      // Check unique table_number per branch
      const conflict = await db
        .selectFrom('restaurant_tables')
        .select('id')
        .where('organization_id', '=', req.organizationId!)
        .where('branch_id', '=', branchId)
        .where('table_number', '=', body.table_number)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (conflict) {
        throw conflictError(`Table number '${body.table_number}' already exists in this branch`);
      }

      const id = uuidv4();
      await db
        .insertInto('restaurant_tables')
        .values({
          id,
          organization_id: req.organizationId!,
          branch_id: branchId,
          table_number: body.table_number,
          name: body.name ?? null,
          area_id: body.area_id ?? null,
          capacity: body.capacity,
          min_capacity: body.min_capacity,
          shape: body.shape,
          status: body.status,
          position_x: body.position_x,
          position_y: body.position_y,
          position_z: body.position_z,
          rotation: body.rotation,
          dimensions: body.dimensions ? JSON.stringify(body.dimensions) : null,
          metadata: body.metadata ? JSON.stringify(body.metadata) : null,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute();

      const created = await db
        .selectFrom('restaurant_tables')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const body = updateTableSchema.parse(req.body);

      const existing = await db
        .selectFrom('restaurant_tables')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!existing) throw notFoundError('Table not found');

      const updateData: Record<string, unknown> = { updated_at: new Date() };
      if (body.table_number !== undefined) updateData.table_number = body.table_number;
      if (body.name !== undefined) updateData.name = body.name;
      if (body.area_id !== undefined) updateData.area_id = body.area_id;
      if (body.capacity !== undefined) updateData.capacity = body.capacity;
      if (body.min_capacity !== undefined) updateData.min_capacity = body.min_capacity;
      if (body.shape !== undefined) updateData.shape = body.shape;
      if (body.status !== undefined) updateData.status = body.status;
      if (body.position_x !== undefined) updateData.position_x = body.position_x;
      if (body.position_y !== undefined) updateData.position_y = body.position_y;
      if (body.position_z !== undefined) updateData.position_z = body.position_z;
      if (body.rotation !== undefined) updateData.rotation = body.rotation;
      if (body.dimensions !== undefined) updateData.dimensions = JSON.stringify(body.dimensions);
      if (body.metadata !== undefined) updateData.metadata = JSON.stringify(body.metadata);

      await db
        .updateTable('restaurant_tables')
        .set(updateData)
        .where('id', '=', req.params.id)
        .execute();

      const updated = await db
        .selectFrom('restaurant_tables')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      await db
        .updateTable('restaurant_tables')
        .set({ deleted_at: new Date(), updated_at: new Date() })
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .execute();

      res.json({ success: true, message: 'Table deleted successfully' });
    } catch (err) {
      next(err);
    }
  });

  // Table Occupancy / Session Actions
  router.post('/:id/occupy', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const table = await db
        .selectFrom('restaurant_tables')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!table) throw notFoundError('Table not found');

      const guestCount = Number(req.body.guest_count || table.capacity || 2);
      const orderId = req.body.order_id ?? null;
      const sessionId = uuidv4();

      await db.transaction().execute(async (trx) => {
        await trx
          .insertInto('table_sessions')
          .values({
            id: sessionId,
            organization_id: req.organizationId!,
            branch_id: table.branch_id,
            table_id: table.id,
            order_id: orderId,
            guest_count: guestCount,
            started_at: new Date(),
            server_id: req.userId ?? null,
            created_at: new Date(),
            updated_at: new Date(),
          })
          .execute();

        await trx
          .updateTable('restaurant_tables')
          .set({
            status: 'occupied',
            current_order_id: orderId,
            updated_at: new Date(),
          })
          .where('id', '=', table.id)
          .execute();
      });

      res.json({ success: true, sessionId, status: 'occupied' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/vacate', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const table = await db
        .selectFrom('restaurant_tables')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!table) throw notFoundError('Table not found');

      const nextStatus = req.body.needs_cleaning ? 'cleaning' : 'available';

      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('table_sessions')
          .set({ ended_at: new Date(), updated_at: new Date() })
          .where('table_id', '=', table.id)
          .where('ended_at', 'is', null)
          .execute();

        await trx
          .updateTable('restaurant_tables')
          .set({
            status: nextStatus,
            current_order_id: null,
            current_reservation_id: null,
            updated_at: new Date(),
          })
          .where('id', '=', table.id)
          .execute();
      });

      res.json({ success: true, status: nextStatus });
    } catch (err) {
      next(err);
    }
  });

  // Transfer Table (e.g. guest moved from Table 4 to Table 9)
  router.post('/:id/transfer', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const body = transferTableSchema.parse(req.body);

      const sourceTable = await db
        .selectFrom('restaurant_tables')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!sourceTable) throw notFoundError('Source table not found');

      const targetTable = await db
        .selectFrom('restaurant_tables')
        .selectAll()
        .where('id', '=', body.target_table_id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!targetTable) throw notFoundError('Target table not found');
      if (targetTable.status === 'occupied') {
        throw conflictError(`Target table ${targetTable.table_number} is already occupied`);
      }

      await db.transaction().execute(async (trx) => {
        // Move active session if any
        await trx
          .updateTable('table_sessions')
          .set({ table_id: targetTable.id, updated_at: new Date() })
          .where('table_id', '=', sourceTable.id)
          .where('ended_at', 'is', null)
          .execute();

        // Update active order table_id if assigned
        if (sourceTable.current_order_id) {
          await trx
            .updateTable('orders')
            .set({ table_id: targetTable.id, updated_at: new Date() })
            .where('id', '=', sourceTable.current_order_id)
            .execute();
        }

        // Vacate source table
        await trx
          .updateTable('restaurant_tables')
          .set({
            status: 'available',
            current_order_id: null,
            current_reservation_id: null,
            updated_at: new Date(),
          })
          .where('id', '=', sourceTable.id)
          .execute();

        // Occupy target table
        await trx
          .updateTable('restaurant_tables')
          .set({
            status: 'occupied',
            current_order_id: sourceTable.current_order_id,
            current_reservation_id: sourceTable.current_reservation_id,
            updated_at: new Date(),
          })
          .where('id', '=', targetTable.id)
          .execute();
      });

      res.json({
        success: true,
        message: `Successfully transferred from Table ${sourceTable.table_number} to Table ${targetTable.table_number}`,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
