import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, parsePagination, parseSort } from '../../utils/http.js';
import { notifyUsers, writeAudit } from '../../utils/audit.js';

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

const taskBody = z.object({
  title: z.string().trim().min(2, 'Task title is required').max(160),
  description: z.string().trim().max(4000).nullish(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED']).default('TODO'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  dueAt: z.coerce.date().nullish(),
  assigneeId: z.string().cuid().nullish(),
  eventId: z.string().cuid().nullish(),
});

async function assertTaskRelations(orgId: string, input: { assigneeId?: string | null; eventId?: string | null }) {
  if (input.assigneeId) {
    const member = await prisma.membership.findFirst({ where: { orgId, userId: input.assigneeId, status: 'ACTIVE' } });
    if (!member) throw ApiError.badRequest('The assignee is not a member of this organization.');
  }
  if (input.eventId) {
    const event = await prisma.event.findFirst({ where: { id: input.eventId, orgId, deletedAt: null } });
    if (!event) throw ApiError.badRequest('The linked event was not found in this organization.');
  }
}

tasksRouter.get(
  '/',
  requirePermission('tasks.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const { field, dir } = parseSort(req.query, ['createdAt', 'dueAt', 'priority', 'status', 'title'], 'createdAt:desc');
    const q = String(req.query.q ?? '').trim();

    const where = {
      orgId: ctx.orgId,
      ...(q ? { title: { contains: q, mode: 'insensitive' as const } } : {}),
      ...(req.query.status ? { status: String(req.query.status) as never } : {}),
      ...(req.query.priority ? { priority: String(req.query.priority) as never } : {}),
      ...(req.query.eventId ? { eventId: String(req.query.eventId) } : {}),
      ...(req.query.assigneeId ? { assigneeId: String(req.query.assigneeId) } : {}),
      ...(req.query.overdue === 'true'
        ? { dueAt: { lt: new Date() }, status: { not: 'COMPLETED' as const } }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.task.findMany({
        where,
        skip,
        take,
        orderBy: { [field]: dir },
        include: {
          assignee: { select: { id: true, name: true, avatarUrl: true } },
          event: { select: { id: true, code: true, title: true } },
          _count: { select: { comments: true } },
        },
      }),
      prisma.task.count({ where }),
    ]);
    res.json({ items, total, page, pageSize });
  }),
);

tasksRouter.post(
  '/',
  requirePermission('tasks.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = taskBody.parse(req.body);
    await assertTaskRelations(ctx.orgId, body);
    const task = await prisma.task.create({
      data: {
        orgId: ctx.orgId,
        title: body.title,
        description: body.description ?? null,
        status: body.status,
        priority: body.priority,
        dueAt: body.dueAt ?? null,
        assigneeId: body.assigneeId ?? null,
        eventId: body.eventId ?? null,
        createdById: ctx.userId,
        completedAt: body.status === 'COMPLETED' ? new Date() : null,
      },
      include: { assignee: { select: { id: true, name: true } }, event: { select: { id: true, title: true } } },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'task.created',
      entityType: 'task',
      entityId: task.id,
      summary: `Created task "${task.title}"`,
      ip: req.ip,
    });
    if (task.assigneeId && task.assigneeId !== ctx.userId) {
      await notifyUsers(ctx.orgId, [task.assigneeId], {
        type: 'TASK',
        title: 'A task was assigned to you',
        body: task.title,
        entityType: 'task',
        entityId: task.id,
      });
    }
    res.status(201).json({ task });
  }),
);

tasksRouter.get(
  '/:id',
  requirePermission('tasks.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const task = await prisma.task.findFirst({
      where: { id: req.params.id, orgId: ctx.orgId },
      include: {
        assignee: { select: { id: true, name: true, email: true } },
        createdBy: { select: { id: true, name: true } },
        event: { select: { id: true, code: true, title: true } },
        comments: { orderBy: { createdAt: 'asc' }, include: { user: { select: { id: true, name: true } } } },
      },
    });
    if (!task) throw ApiError.notFound('Task not found');
    res.json({ task });
  }),
);

tasksRouter.patch(
  '/:id',
  requirePermission('tasks.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.task.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Task not found');
    const body = taskBody.partial().parse(req.body);
    await assertTaskRelations(ctx.orgId, body);

    const task = await prisma.task.update({
      where: { id: existing.id },
      data: {
        ...body,
        description: body.description ?? undefined,
        dueAt: body.dueAt === undefined ? undefined : body.dueAt,
        assigneeId: body.assigneeId === undefined ? undefined : body.assigneeId,
        eventId: body.eventId === undefined ? undefined : body.eventId,
        completedAt:
          body.status === 'COMPLETED' ? existing.completedAt ?? new Date() : body.status ? null : existing.completedAt,
      },
    });
    if (body.assigneeId && body.assigneeId !== existing.assigneeId && body.assigneeId !== ctx.userId) {
      await notifyUsers(ctx.orgId, [body.assigneeId], {
        type: 'TASK',
        title: 'A task was assigned to you',
        body: task.title,
        entityType: 'task',
        entityId: task.id,
      });
    }
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'task.updated',
      entityType: 'task',
      entityId: task.id,
      summary: `Updated task "${task.title}"`,
      ip: req.ip,
    });
    res.json({ task });
  }),
);

tasksRouter.delete(
  '/:id',
  requirePermission('tasks.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.task.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Task not found');
    if (existing.createdById !== ctx.userId && !['OWNER', 'ADMIN', 'EVENT_MANAGER'].includes(ctx.role)) {
      throw ApiError.forbidden('Only the task creator or a manager can delete this task.');
    }
    await prisma.task.delete({ where: { id: existing.id } });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'task.deleted',
      entityType: 'task',
      entityId: existing.id,
      summary: `Deleted task "${existing.title}"`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

tasksRouter.get(
  '/:id/comments',
  requirePermission('tasks.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const task = await prisma.task.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!task) throw ApiError.notFound('Task not found');
    const comments = await prisma.taskComment.findMany({
      where: { taskId: task.id },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { id: true, name: true } } },
    });
    res.json({ comments });
  }),
);

tasksRouter.post(
  '/:id/comments',
  requirePermission('tasks.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const task = await prisma.task.findFirst({
      where: { id: req.params.id, orgId: ctx.orgId },
      include: { assignee: { select: { id: true } }, createdBy: { select: { id: true } } },
    });
    if (!task) throw ApiError.notFound('Task not found');
    const body = z.object({ body: z.string().trim().min(1, 'Write a comment').max(2000) }).parse(req.body);
    const comment = await prisma.taskComment.create({
      data: { taskId: task.id, userId: ctx.userId, body: body.body },
      include: { user: { select: { id: true, name: true } } },
    });
    await notifyUsers(ctx.orgId, [task.assigneeId, task.createdById], {
      type: 'TASK',
      title: 'New comment on a task',
      body: `${ctx.user.name}: ${body.body.slice(0, 120)}`,
      entityType: 'task',
      entityId: task.id,
    });
    res.status(201).json({ comment });
  }),
);
