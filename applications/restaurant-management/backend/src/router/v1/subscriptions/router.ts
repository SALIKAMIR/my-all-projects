import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { getEnv, planGrantsFor, DEFAULT_PLANS } from '@esenziat/config';
import { notFoundError, conflictError } from '../../../error-handler.js';

export function subscriptionsRouter(): Router {
  const router = Router();

  // List plans (platform-facing)
  router.get('/plans', async (_req: AuthenticatedRequest, res, next) => {
    try {
      const env = getEnv();
      const plans = Object.values(DEFAULT_PLANS).map((p) => ({
        ...p,
        price_monthly: env.ESENZIAT_PAYMENT_SANDBOX === '1' ? p.priceMonthly : p.priceMonthly,
        price_annual: env.ESENZIAT_PAYMENT_SANDBOX === '1' ? p.priceAnnual : p.priceAnnual,
      }));
      res.json({ items: plans });
    } catch (err) {
      next(err);
    }
  });

  // Subscription for an organization
  router.get('/subscription', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const sub = await db
        .selectFrom('subscriptions')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .orderBy('created_at', 'desc')
        .executeTakeFirst();

      if (!sub) {
        return res.json({ item: null });
      }

      const plan = DEFAULT_PLANS[sub.plan_id as keyof typeof DEFAULT_PLANS];
      res.json({ item: { ...sub, plan } });
    } catch (err) {
      next(err);
    }
  });

  router.post('/subscription', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        plan_id: z.string().min(1),
        payment_method_id: z.string().uuid().nullable().optional(),
        trial_days: z.number().int().min(0).optional(),
      }).parse(req.body);

      const db = getDb();
      const env = getEnv();

      const existing = await db
        .selectFrom('subscriptions')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .orderBy('created_at', 'desc')
        .executeTakeFirst();

      if (existing && existing.status !== 'cancelled') {
        throw conflictError('An active subscription already exists for this organization');
      }

      const planId = body.plan_id.toLowerCase();
      const plan = DEFAULT_PLANS[planId as keyof typeof DEFAULT_PLANS];
      if (!plan) {
        throw notFoundError('Plan');
      }

      const trialDays = body.trial_days ?? env.ESENZIAT_PLAN_TRIAL_DAYS;

      const id = uuidv4();
      const now = new Date();
      const trialEndDate = new Date(now.getTime() + Number(trialDays) * 24 * 60 * 60 * 1000);

      const subscription = await db
        .insertInto('subscriptions')
        .values({
          id,
          organization_id: req.organizationId!,
          plan_id: planId,
          status: 'trialing',
          billing_mode: plan.billingMode,
          current_period_start: now,
          current_period_end: trialEndDate,
          trial_ends_at: trialEndDate,
          trial_days: Number(trialDays),
          amount_due: 0,
          currency: 'INR',
          payment_status: 'pending',
          payment_method_id: body.payment_method_id ?? null,
          next_billing_at: trialEndDate,
          granted_storage_mb: plan.storageMB,
          granted_max_branches: plan.maxBranches,
          granted_max_staff: plan.maxStaff,
          granted_max_orders_per_day: plan.maxOrdersPerDay,
          feature_flags: plan.features,
          created_by: req.userId ?? null,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        })
        .returningAll()
        .executeTakeFirst();

      res.status(201).json({ item: subscription });
    } catch (err) {
      next(err);
    }
  });

  router.post('/subscription/cancel', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        reason: z.string().optional(),
        immediate: z.boolean().default(false),
      }).parse(req.body);

      const db = getDb();

      const sub = await db
        .selectFrom('subscriptions')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .orderBy('created_at', 'desc')
        .executeTakeFirst();

      if (!sub) throw notFoundError('Subscription');
      if (sub.status === 'cancelled') throw conflictError('Subscription is already cancelled');

      const now = new Date();
      const cancelledAt = body.immediate ? now : sub.next_billing_at ?? now;

      await db
        .updateTable('subscriptions')
        .set({
          status: 'cancelled',
          cancellation_reason: body.reason ?? null,
          cancelled_at: cancelledAt,
          cancelled_by: req.userId ?? null,
          updated_at: now,
        })
        .where('id', '=', sub.id)
        .execute();

      const updated = await db
        .selectFrom('subscriptions')
        .selectAll()
        .where('id', '=', sub.id)
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  router.get('/subscription/grants', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const sub = await db
        .selectFrom('subscriptions')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .orderBy('created_at', 'desc')
        .executeTakeFirst();

      let grants;
      if (!sub || sub.status === 'cancelled') {
        grants = { storageMB: 0, maxBranches: 0, maxStaff: 0, maxOrdersPerDay: 0, featureFlags: new Set() };
      } else {
        const plan = DEFAULT_PLANS[sub.plan_id as keyof typeof DEFAULT_PLANS];
        const g = plan ? planGrantsFor(sub.plan_id as keyof typeof DEFAULT_PLANS) : planGrantsFor('starter');
        grants = {
          storageMB: Math.min(sub.granted_storage_mb ?? g.storageMB, g.storageMB),
          maxBranches: Math.min(sub.granted_max_branches ?? g.maxBranches, g.maxBranches),
          maxStaff: Math.min(sub.granted_max_staff ?? g.maxStaff, g.maxStaff),
          maxOrdersPerDay: Math.min(sub.granted_max_orders_per_day ?? g.maxOrdersPerDay, g.maxOrdersPerDay),
          featureFlags: new Set(sub.feature_flags ?? g.featureFlags),
        };
      }

      const usage = {
        branches_count: await db
          .selectFrom('branches')
          .select(db.func.countAll().as('cnt'))
          .where('organization_id', '=', req.organizationId!)
          .where('deleted_at', 'is', null)
          .executeTakeFirst(),
        staff_count: await db
          .selectFrom('users')
          .select(db.func.countAll().as('cnt'))
          .where('tenant_id', '=', req.tenantId!)
          .where('deleted_at', 'is', null)
          .where('status', '=', 'active')
          .executeTakeFirst(),
      };

      res.json({
        grants,
        usage: {
          branches_count: Number(usage.branches_count?.cnt ?? 0),
          staff_count: Number(usage.staff_count?.cnt ?? 0),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/subscription/invoices', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { page = '1', pageSize = '25' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 25));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const countRow = await db
        .selectFrom('subscription_invoices')
        .select(db.func.countAll().as('cnt'))
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('subscription_invoices')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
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

  return router;
}
