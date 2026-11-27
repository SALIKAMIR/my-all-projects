import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError, forbiddenError } from '../../../error-handler.js';

export function approvalsRouter(): Router {
  const router = Router();

  router.get('/approvals', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { status, type, requester_id, page = '1', pageSize = '25' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 25));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('approval_requests.organization_id'), req.organizationId!),
        db.isNull(db.ref('approval_requests.deleted_at')),
      ];

      if (status) conditions.push(db.eq(db.ref('approval_requests.status'), String(status)));
      if (type) conditions.push(db.eq(db.ref('approval_requests.type'), String(type)));
      if (requester_id) conditions.push(db.eq(db.ref('approval_requests.requester_id'), String(requester_id)));

      const countRow = await db
        .selectFrom('approval_requests')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('approval_requests')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('created_at', 'desc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      const enriched = await Promise.all(
        rows.map(async (reqItem) => {
          const approvals = await db
            .selectFrom('approval_steps')
            .selectAll()
            .where('approval_request_id', '=', reqItem.id)
            .orderBy('step_order', 'asc')
            .execute();
          return { ...reqItem, steps: approvals };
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

  router.get('/approvals/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const approval = await db
        .selectFrom('approval_requests')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!approval) throw notFoundError('Approval request');

      const steps = await db
        .selectFrom('approval_steps')
        .selectAll()
        .where('approval_request_id', '=', req.params.id)
        .orderBy('step_order', 'asc')
        .execute();

      res.json({ item: { ...approval, steps } });
    } catch (err) {
      next(err);
    }
  });

  router.post('/approvals', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        type: z.enum(['refund', 'discount', 'order_void', 'stock_adjustment', 'purchase_order', 'vendor_payment', 'cash_adjustment', 'expense', 'data_export', 'permission_change', 'financial_adjustment']),
        title: z.string().min(1),
        description: z.string().optional(),
        requester_id: z.string().uuid(),
        required_approver_count: z.number().int().min(1).optional(),
        steps: z.array(z.object({
          approver_id: z.string().uuid(),
          step_order: z.number().int().min(1),
          role_slug: z.string().optional(),
          branch_id: z.string().uuid().nullable().optional(),
        })).min(1),
        metadata: z.record(z.string(), z.unknown()).optional(),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      // Verify requester belongs to organization
      const requester = await db
        .selectFrom('users')
        .selectAll()
        .where('id', '=', body.requester_id)
        .where('tenant_id', '=', req.tenantId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!requester) {
        throw notFoundError('Requester user');
      }

      await db.transaction().execute(async (trx) => {
        await trx
          .insertInto('approval_requests')
          .values({
            id,
            organization_id: req.organizationId!,
            type: body.type,
            title: body.title,
            description: body.description ?? null,
            requester_id: body.requester_id,
            status: 'pending',
            required_approver_count: body.required_approver_count ?? body.steps.length,
            metadata: body.metadata ?? null,
            created_by: req.userId ?? null,
            created_at: now,
            updated_at: now,
            deleted_at: null,
          })
          .execute();

        for (const step of body.steps) {
          await trx
            .insertInto('approval_steps')
            .values({
              id: uuidv4(),
              approval_request_id: id,
              step_order: step.step_order,
              approver_id: step.approver_id,
              role_slug: step.role_slug ?? null,
              branch_id: step.branch_id ?? null,
              status: 'pending',
              created_at: now,
              updated_at: now,
              deleted_at: null,
            })
            .execute();
        }
      });

      const created = await db
        .selectFrom('approval_requests')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      const steps = await db
        .selectFrom('approval_steps')
        .selectAll()
        .where('approval_request_id', '=', id)
        .orderBy('step_order', 'asc')
        .execute();

      res.status(201).json({ item: { ...created, steps } });
    } catch (err) {
      next(err);
    }
  });

  router.post('/approvals/:id/approve', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        comment: z.string().optional(),
        reason: z.string().optional(),
      }).parse(req.body);

      const db = getDb();
      const now = new Date();

      const approval = await db
        .selectFrom('approval_requests')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!approval) throw notFoundError('Approval request');

      // Find a pending step assigned to the current user
      const step = await db
        .selectFrom('approval_steps')
        .selectAll()
        .where('approval_request_id', '=', req.params.id)
        .where('approver_id', '=', req.userId!)
        .where('status', '=', 'pending')
        .where('deleted_at', 'is', null)
        .orderBy('step_order', 'asc')
        .executeTakeFirst();

      if (!step) {
        throw forbiddenError('No pending approval step assigned to you for this request');
      }

      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('approval_steps')
          .set({
            status: 'approved',
            approved_by: req.userId ?? null,
            approved_at: now,
            comment: body.comment ?? null,
            reason: body.reason ?? null,
            updated_at: now,
          })
          .where('id', '=', step.id)
          .execute();

        // Check if all steps approved
        const pendingSteps = await trx
          .selectFrom('approval_steps')
          .select(db.func.countAll().as('cnt'))
          .where('approval_request_id', '=', req.params.id)
          .where('status', '=', 'pending')
          .where('deleted_at', 'is', null)
          .executeTakeFirst();

        if (Number(pendingSteps?.cnt ?? 0) === 0) {
          await trx
            .updateTable('approval_requests')
            .set({
              status: 'approved',
              approved_at: now,
              updated_at: now,
            })
            .where('id', '=', req.params.id)
            .execute();
        }
      });

      const updated = await db
        .selectFrom('approval_requests')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      const steps = await db
        .selectFrom('approval_steps')
        .selectAll()
        .where('approval_request_id', '=', req.params.id)
        .orderBy('step_order', 'asc')
        .execute();

      res.json({ item: { ...updated, steps } });
    } catch (err) {
      next(err);
    }
  });

  router.post('/approvals/:id/reject', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        comment: z.string().min(1),
        reason: z.string().optional(),
      }).parse(req.body);

      const db = getDb();
      const now = new Date();

      const approval = await db
        .selectFrom('approval_requests')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!approval) throw notFoundError('Approval request');

      const step = await db
        .selectFrom('approval_steps')
        .selectAll()
        .where('approval_request_id', '=', req.params.id)
        .where('approver_id', '=', req.userId!)
        .where('status', '=', 'pending')
        .where('deleted_at', 'is', null)
        .orderBy('step_order', 'asc')
        .executeTakeFirst();

      if (!step) {
        throw forbiddenError('No pending approval step assigned to you for this request');
      }

      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('approval_steps')
          .set({
            status: 'rejected',
            rejected_by: req.userId ?? null,
            rejected_at: now,
            comment: body.comment,
            reason: body.reason ?? null,
            updated_at: now,
          })
          .where('id', '=', step.id)
          .execute();

        await trx
          .updateTable('approval_requests')
          .set({
            status: 'rejected',
            rejected_at: now,
            rejection_reason: body.comment,
            updated_at: now,
          })
          .where('id', '=', req.params.id)
          .execute();
      });

      const updated = await db
        .selectFrom('approval_requests')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      const steps = await db
        .selectFrom('approval_steps')
        .selectAll()
        .where('approval_request_id', '=', req.params.id)
        .orderBy('step_order', 'asc')
        .execute();

      res.json({ item: { ...updated, steps } });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
