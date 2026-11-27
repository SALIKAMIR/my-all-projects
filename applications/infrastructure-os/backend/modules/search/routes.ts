import { Router } from 'express';
import { db } from '../../db/client.js';
import { accessibleProjectIds, hasPermission, isClientUser, requireAuth } from '../../middleware/auth.js';
import { asyncHandler, badRequest } from '../../lib/errors.js';

const router = Router();
router.use(requireAuth);

interface ResultItem {
  id: string;
  title: string;
  subtitle: string | null;
  link: string;
  group: string;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) {
      res.json({ query: q, groups: [], total: 0 });
      return;
    }
    const term = `%${q}%`;
    const projectIds = await accessibleProjectIds(req);
    const client = isClientUser(req);
    if (projectIds && !projectIds.length) {
      res.json({ query: q, groups: [], total: 0 });
      return;
    }
    const projectScope = projectIds
      ? ` AND p.project_id = ANY($4::uuid[])`
      : '';
    const groups: { group: string; items: ResultItem[] }[] = [];

    const push = (group: string, items: ResultItem[]) => {
      if (items.length) groups.push({ group, items });
    };

    if (hasPermission(req, 'projects.view') || client) {
      const params: unknown[] = [req.companyId, term, term];
      if (projectIds) params.push(projectIds);
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT id, code, name, status, client_name FROM projects
          WHERE company_id = $1 AND deleted_at IS NULL
            AND (name ILIKE $2 OR code ILIKE $3 OR client_name ILIKE $2)
            ${projectIds ? 'AND id = ANY($4::uuid[])' : ''}
          ORDER BY created_at DESC LIMIT 6`,
        params,
      );
      push(
        'Projects',
        rows.map((row) => ({
          id: String(row.id),
          title: `${row.code} — ${row.name}`,
          subtitle: `${row.status} · ${row.client_name ?? 'No client'}`,
          link: `/projects/${row.id}`,
          group: 'Projects',
        })),
      );
    }

    if (hasPermission(req, 'drawings.view')) {
      const params: unknown[] = [req.companyId, term, term];
      if (projectIds) params.push(projectIds);
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT d.id, d.number, d.title, d.status, d.project_id FROM drawings d
          WHERE d.company_id = $1 AND d.deleted_at IS NULL
            AND (d.number ILIKE $2 OR d.title ILIKE $3)
            ${projectIds ? 'AND d.project_id = ANY($4::uuid[])' : ''}
            ${client ? "AND d.status = 'approved'" : ''}
          ORDER BY d.updated_at DESC LIMIT 6`,
        params,
      );
      push(
        'Drawings',
        rows.map((row) => ({
          id: String(row.id),
          title: `${row.number} — ${row.title}`,
          subtitle: `Drawing · ${row.status}`,
          link: `/drawings/${row.id}`,
          group: 'Drawings',
        })),
      );
    }

    if (hasPermission(req, 'documents.view')) {
      const params: unknown[] = [req.companyId, term, term];
      if (projectIds) params.push(projectIds);
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT d.id, d.title, d.category, d.status, d.project_id FROM documents d
          WHERE d.company_id = $1 AND d.deleted_at IS NULL
            AND (d.title ILIKE $2 OR d.description ILIKE $3)
            ${projectIds ? 'AND d.project_id = ANY($4::uuid[])' : ''}
            ${client ? "AND d.visibility = 'client' AND d.status = 'approved'" : ''}
          ORDER BY d.updated_at DESC LIMIT 6`,
        params,
      );
      push(
        'Documents',
        rows.map((row) => ({
          id: String(row.id),
          title: String(row.title),
          subtitle: `Document · ${row.category}`,
          link: `/documents?projectId=${row.project_id}&document=${row.id}`,
          group: 'Documents',
        })),
      );
    }

    if (!client && hasPermission(req, 'schedule.view')) {
      const params: unknown[] = [req.companyId, term];
      if (projectIds) params.push(projectIds);
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT t.id, t.name, t.status, t.end_date, t.project_id FROM project_tasks t
          WHERE t.company_id = $1 AND t.deleted_at IS NULL AND t.name ILIKE $2
            ${projectIds ? 'AND t.project_id = ANY($3::uuid[])' : ''}
          ORDER BY t.end_date LIMIT 6`,
        params,
      );
      push(
        'Tasks',
        rows.map((row) => ({
          id: String(row.id),
          title: String(row.name),
          subtitle: `${row.status} · due ${row.end_date}`,
          link: `/projects/${row.project_id}/gantt?task=${row.id}`,
          group: 'Tasks',
        })),
      );
    }

    const companyResources: { group: string; permission: string; sql: string; link: string }[] = [
      {
        group: 'Contractors',
        permission: 'labour.view',
        sql: `SELECT id, name AS title, trade AS subtitle FROM contractors
               WHERE company_id = $1 AND name ILIKE $2 LIMIT 5`,
        link: '/resources/contractors',
      },
      {
        group: 'Suppliers',
        permission: 'procurement.view',
        sql: `SELECT id, name AS title, category AS subtitle FROM suppliers
               WHERE company_id = $1 AND name ILIKE $2 LIMIT 5`,
        link: '/resources/suppliers',
      },
      {
        group: 'Materials',
        permission: 'inventory.view',
        sql: `SELECT id, name AS title, code AS subtitle FROM material_items
               WHERE company_id = $1 AND (name ILIKE $2 OR code ILIKE $2) LIMIT 5`,
        link: '/resources/material-items',
      },
    ];

    for (const definition of companyResources) {
      if (!hasPermission(req, definition.permission)) continue;
      const { rows } = await db.query<Record<string, unknown>>(definition.sql, [req.companyId, term]);
      push(
        definition.group,
        rows.map((row) => ({
          id: String(row.id),
          title: String(row.title),
          subtitle: row.subtitle ? `${definition.group} · ${row.subtitle}` : definition.group,
          link: `${definition.link}?focus=${row.id}`,
          group: definition.group,
        })),
      );
    }

    if (!client && hasPermission(req, 'procurement.view')) {
      const params: unknown[] = [req.companyId, term];
      if (projectIds) params.push(projectIds);
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT po.id, po.number, po.status, po.total, po.project_id FROM purchase_orders po
          WHERE po.company_id = $1 AND po.number ILIKE $2
            ${projectIds ? 'AND po.project_id = ANY($3::uuid[])' : ''}
          LIMIT 5`,
        params,
      );
      push(
        'Purchase orders',
        rows.map((row) => ({
          id: String(row.id),
          title: String(row.number),
          subtitle: `${row.status} · ${row.total}`,
          link: `/procurement?projectId=${row.project_id}&order=${row.id}`,
          group: 'Purchase orders',
        })),
      );
    }

    if (!client && hasPermission(req, 'finance.view')) {
      const params: unknown[] = [req.companyId, term];
      if (projectIds) params.push(projectIds);
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT i.id, i.number, i.counterparty, i.status, i.amount, i.project_id FROM invoices i
          WHERE i.company_id = $1 AND i.deleted_at IS NULL AND (i.number ILIKE $2 OR i.counterparty ILIKE $2)
            ${projectIds ? 'AND i.project_id = ANY($3::uuid[])' : ''}
          LIMIT 5`,
        params,
      );
      push(
        'Invoices',
        rows.map((row) => ({
          id: String(row.id),
          title: `${row.number} — ${row.counterparty}`,
          subtitle: `${row.status} · ${row.amount}`,
          link: `/finance?projectId=${row.project_id}&invoice=${row.id}`,
          group: 'Invoices',
        })),
      );
    }

    if (hasPermission(req, 'rfis.view')) {
      const params: unknown[] = [req.companyId, term];
      if (projectIds) params.push(projectIds);
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT r.id, r.number, r.subject, r.status, r.project_id FROM rfis r
          WHERE r.company_id = $1 AND (r.number ILIKE $2 OR r.subject ILIKE $2)
            ${projectIds ? 'AND r.project_id = ANY($3::uuid[])' : ''}
          LIMIT 5`,
        params,
      );
      push(
        'RFIs',
        rows.map((row) => ({
          id: String(row.id),
          title: `${row.number} — ${row.subject}`,
          subtitle: `RFI · ${row.status}`,
          link: `/projects/${row.project_id}?tab=rfis`,
          group: 'RFIs',
        })),
      );
    }

    if (!client && hasPermission(req, 'boq.view')) {
      const params: unknown[] = [req.companyId, term];
      if (projectIds) params.push(projectIds);
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT i.id, i.description, i.boq_id, i.item_no, i.boq_id AS project_link FROM boq_items i
          WHERE i.company_id = $1 AND i.description ILIKE $2
            ${projectIds ? 'AND i.project_id = ANY($3::uuid[])' : ''}
          LIMIT 5`,
        params,
      );
      push(
        'BOQ items',
        rows.map((row) => ({
          id: String(row.id),
          title: `${row.item_no ?? ''} ${row.description}`.trim(),
          subtitle: 'Bill of quantities item',
          link: `/boq/${row.boq_id}`,
          group: 'BOQ items',
        })),
      );
    }

    if (!client && hasPermission(req, 'documents.view')) {
      const params: unknown[] = [req.companyId, term];
      if (projectIds) params.push(projectIds);
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT th.id, th.title, th.project_id FROM project_threads th
          WHERE th.company_id = $1 AND th.title ILIKE $2
            ${projectIds ? 'AND th.project_id = ANY($3::uuid[])' : ''} LIMIT 5`,
        params,
      );
      push(
        'Discussions',
        rows.map((row) => ({
          id: String(row.id),
          title: String(row.title),
          subtitle: 'Discussion thread',
          link: `/messages?thread=${row.id}`,
          group: 'Discussions',
        })),
      );
    }

    if (!client && hasPermission(req, 'equipment.view')) {
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT id, name, code FROM equipment WHERE company_id = $1 AND (name ILIKE $2 OR code ILIKE $2) LIMIT 5`,
        [req.companyId, term],
      );
      push(
        'Equipment',
        rows.map((row) => ({
          id: String(row.id),
          title: String(row.name),
          subtitle: `Equipment · ${row.code}`,
          link: `/resources/equipment?focus=${row.id}`,
          group: 'Equipment',
        })),
      );
    }

    const total = groups.reduce((sum, group) => sum + group.items.length, 0);
    res.json({ query: q, groups, total });
  }),
);

export default router;
