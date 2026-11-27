import { Router } from 'express';
import { db } from '../../db/client.js';
import { assertProjectAccess, accessibleProjectIds, hasPermission, isClientUser, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, forbidden, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { uuid } from '../../lib/crypto.js';
import { getResource, RESOURCES } from './registry.js';
import type { FieldDef, ResourceDef } from './types.js';

const router = Router();
router.use(requireAuth);

const SAFE_IDENT = /^[a-z_][a-z0-9_]*$/i;

/** Tables that carry a real project_id column (used to scope client access). */
const TABLES_WITH_PROJECT = new Set<string>([
  'warehouses', 'stock_transactions', 'audit_logs', 'documents', 'document_versions',
  'document_annotations', 'rfis', 'rfi_responses', 'project_threads', 'project_announcements',
  'client_portal_access', 'approvals', 'approval_steps', 'invoices', 'invoice_lines',
  'purchase_orders', 'purchase_order_lines', 'goods_receipts', 'goods_receipt_lines',
  'supplier_quotations', 'supplier_quotation_lines', 'purchase_requisitions',
  'purchase_requisition_lines', 'material_consumption', 'sites', 'daily_progress_reports',
  'dpr_labour_entries', 'dpr_material_entries', 'dpr_equipment_entries', 'site_diaries',
  'site_instructions', 'work_orders', 'attendance', 'equipment_assignments',
  'equipment_usage_logs', 'inspections', 'inspection_results', 'non_conformance_reports',
  'corrective_actions', 'safety_records', 'incident_reports', 'drawings', 'drawing_versions',
  'drawing_layers', 'drawing_annotations', 'drawing_comments', 'measurements', 'boqs', 'boq_items',
  'budgets', 'estimates', 'contracts', 'variation_orders', 'expenses', 'project_tasks',
  'project_phases', 'project_milestones', 'project_risks', 'project_issues', 'project_resources',
  'buildings', 'building_floors', 'buildings_rooms', 'design_revisions', 'model_references',
  'project_compliance_items', 'meetings', 'meeting_attendees',
]);

function ident(value: string): string {
  if (!SAFE_IDENT.test(value)) throw badRequest(`Unsafe identifier: ${value}`);
  return `"${value}"`;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : String(value ?? '');
}

function coerceField(key: string, field: FieldDef, raw: unknown): unknown {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') {
    return field.required ? undefined : null;
  }
  switch (field.type) {
    case 'number':
    case 'money': {
      const num = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, ''));
      if (!Number.isFinite(num)) throw badRequest(`${field.label} must be a number`);
      if (field.min !== undefined && num < field.min) throw badRequest(`${field.label} must be at least ${field.min}`);
      if (field.max !== undefined && num > field.max) throw badRequest(`${field.label} must be at most ${field.max}`);
      return num;
    }
    case 'checkbox':
      return raw === true || raw === 'true' || raw === 1 || raw === '1';
    case 'date': {
      const text = asString(raw).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw badRequest(`${field.label} must use YYYY-MM-DD`);
      return text;
    }
    case 'select': {
      const text = asString(raw);
      if (field.options && !field.options.includes(text)) {
        throw badRequest(`${field.label} must be one of: ${field.options.join(', ')}`);
      }
      return text;
    }
    case 'json':
    case 'tags': {
      if (typeof raw === 'string') {
        try {
          return JSON.parse(raw);
        } catch {
          throw badRequest(`${field.label} must be valid JSON`);
        }
      }
      return raw;
    }
    case 'ref': {
      if (raw === null) return null;
      const text = asString(raw);
      if (!text) return field.required ? undefined : null;
      if (!/^[0-9a-f-]{36}$/i.test(text)) throw badRequest(`${field.label} reference is invalid`);
      return text;
    }
    default: {
      const text = asString(raw);
      if (field.max && text.length > field.max) throw badRequest(`${field.label} is too long`);
      return text;
    }
  }
}

function buildValues(def: ResourceDef, body: Record<string, unknown>, requireAll: boolean) {
  const values: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(def.fields)) {
    if (field.readOnly) continue;
    const has = Object.prototype.hasOwnProperty.call(body, key);
    if (!has && !requireAll) continue;
    const coerced = coerceField(key, field, has ? body[key] : field.default);
    if (coerced === undefined) {
      if (requireAll && field.required) {
        throw badRequest(`${field.label} is required`, [
          { path: key, message: `${field.label} is required` },
        ]);
      }
      if (requireAll && field.default !== undefined) {
        values[key] = field.default;
      }
      continue;
    }
    values[key] = coerced;
  }
  // Drop keys the table does not have (e.g. display-only refs).
  return values;
}

async function resolveRefs(def: ResourceDef, rows: Record<string, unknown>[]) {
  const refs: Record<string, Record<string, string>> = {};
  for (const [key, field] of Object.entries(def.fields)) {
    if (field.type !== 'ref' || !field.ref) continue;
    const rawIds = rows.map((row) => row[key]).filter((v) => typeof v === 'string') as string[];
    const ids = [...new Set(rawIds)];
    if (!ids.length) continue;
    const placeholders = ids.map((_, index) => `$${index + 1}`).join(', ');
    const { rows: labels } = await db.query<Record<string, unknown>>(
      `SELECT id, ${ident(field.ref.labelColumn)} AS __label FROM ${ident(field.ref.table)}
        WHERE id IN (${placeholders})`,
      ids,
    );
    const map: Record<string, string> = {};
    labels.forEach((row) => {
      map[String(row.id)] = String(row.__label ?? '—');
    });
    refs[key] = map;
  }
  return refs;
}

function visibleToUser(def: ResourceDef, req: Parameters<typeof hasPermission>[0]): boolean {
  if (!hasPermission(req, `${def.module}.view`)) return false;
  if (isClientUser(req)) return Boolean(def.clientVisible);
  return true;
}

router.get('/', (req, res) => {
  res.json({
    resources: RESOURCES.filter((def) => visibleToUser(def, req)).map((def) => ({
      key: def.key,
      table: def.table,
      label: def.label,
      singular: def.singular,
      description: def.description,
      module: def.module,
      scope: def.scope,
      fields: def.fields,
      listColumns: def.listColumns,
      searchFields: def.searchFields,
      defaultSort: def.defaultSort,
      defaultDir: def.defaultDir ?? 'desc',
      readOnly: Boolean(def.readOnly),
      statusField: def.statusField ?? null,
      canCreate: !def.readOnly && hasPermission(req, `${def.module}.create`),
      canEdit: !def.readOnly && hasPermission(req, `${def.module}.edit`),
      canDelete: !def.readOnly && hasPermission(req, `${def.module}.delete`),
    })),
  });
});

router.get(
  '/:key',
  asyncHandler(async (req, res) => {
    const def = getResource(req.params.key);
    if (!def) throw notFound('Unknown resource');
    if (!visibleToUser(def, req)) throw forbidden();

    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50)));
    const offset = (page - 1) * limit;
    const params: unknown[] = [req.companyId];
    const where: string[] = ['t.company_id = $1'];

    if (def.softDelete) where.push('t.deleted_at IS NULL');

    if (def.scope === 'project') {
      const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
      if (!projectId) throw badRequest('projectId is required for this resource');
      await assertProjectAccess(req, projectId);
      params.push(projectId);
      where.push(`t.project_id = $${params.length}`);
    } else if (
      typeof req.query.projectId === 'string' &&
      req.query.projectId &&
      TABLES_WITH_PROJECT.has(def.table)
    ) {
      const projectId = req.query.projectId;
      await assertProjectAccess(req, projectId);
      params.push(projectId);
      where.push(`t.project_id = $${params.length}`);
    } else {
      const restricted = TABLES_WITH_PROJECT.has(def.table)
        ? await accessibleProjectIds(req)
        : null;
      if (restricted) {
        if (!restricted.length) {
          res.json({ rows: [], refs: {}, total: 0, page, limit, resource: def.key });
          return;
        }
        params.push(restricted);
        where.push(`(t.project_id IS NULL OR t.project_id = ANY($${params.length}::uuid[]))`);
      }
    }

    if (typeof req.query.parentId === 'string' && req.query.parentId && def.parent) {
      params.push(req.query.parentId);
      where.push(`t.${ident(def.parent.foreignKey)} = $${params.length}`);
    }

    if (typeof req.query.q === 'string' && req.query.q.trim() && def.searchFields.length) {
      const term = `%${req.query.q.trim()}%`;
      const clauses = def.searchFields.map((field) => {
        params.push(term);
        return `t.${ident(field)}::text ILIKE $${params.length}`;
      });
      where.push(`(${clauses.join(' OR ')})`);
    }

    for (const [key, field] of Object.entries(def.fields)) {
      const raw = req.query[key];
      if (typeof raw !== 'string' || raw === '') continue;
      if (!['select', 'ref', 'checkbox', 'number', 'date'].includes(field.type)) continue;
      params.push(field.type === 'checkbox' ? raw === 'true' : raw);
      where.push(`t.${ident(key)} = $${params.length}`);
    }

    const allowedSort = new Set([
      ...Object.keys(def.fields),
      'created_at',
      'updated_at',
      'id',
      'sort_order',
    ]);
    const sort = typeof req.query.sort === 'string' && allowedSort.has(req.query.sort)
      ? req.query.sort
      : def.defaultSort;
    const dir = String(req.query.dir ?? def.defaultDir ?? 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const sql = `SELECT t.*, COUNT(*) OVER() AS __total
                   FROM ${ident(def.table)} t
                  WHERE ${where.join(' AND ')}
                  ORDER BY t.${ident(sort)} ${dir}
                  LIMIT ${limit} OFFSET ${offset}`;

    const { rows } = await db.query(sql, params);
    const total = rows.length ? Number(rows[0].__total) : 0;
    const clean = rows.map((row) => {
      const copy = { ...row };
      delete copy.__total;
      return copy;
    });
    const refs = await resolveRefs(def, clean);
    res.json({ rows: clean, refs, total, page, limit, resource: def.key });
  }),
);

router.get(
  '/:key/:id',
  asyncHandler(async (req, res) => {
    const def = getResource(req.params.key);
    if (!def) throw notFound('Unknown resource');
    if (!visibleToUser(def, req)) throw forbidden();
    const { rows } = await db.query(
      `SELECT * FROM ${ident(def.table)} WHERE id = $1 AND company_id = $2`,
      [req.params.id, req.companyId],
    );
    const row = rows[0];
    if (!row) throw notFound();
    if (def.scope === 'project' && row.project_id) {
      await assertProjectAccess(req, String(row.project_id));
    }
    const refs = await resolveRefs(def, [row]);
    res.json({ row, refs });
  }),
);

router.post(
  '/:key',
  asyncHandler(async (req, res) => {
    const def = getResource(req.params.key);
    if (!def) throw notFound('Unknown resource');
    if (def.readOnly) throw forbidden(`${def.singular} records are managed from their dedicated workspace`);
    if (!hasPermission(req, `${def.module}.create`)) throw forbidden();
    if (isClientUser(req)) throw forbidden();

    const body = (req.body ?? {}) as Record<string, unknown>;
    const values = buildValues(def, body, true);

    let projectId: string | null = null;
    if (def.scope === 'project') {
      projectId = typeof body.projectId === 'string' ? body.projectId : '';
      if (!projectId) throw badRequest('projectId is required');
      await assertProjectAccess(req, projectId);
    } else if (
      typeof body.projectId === 'string' &&
      body.projectId &&
      TABLES_WITH_PROJECT.has(def.table)
    ) {
      await assertProjectAccess(req, body.projectId);
      projectId = body.projectId;
    }

    const id = uuid();
    const columns = ['id', 'company_id', ...Object.keys(values)];
    const params: unknown[] = [id, req.companyId, ...Object.values(values)];
    if (
      projectId &&
      !('project_id' in values) &&
      (def.scope === 'project' || TABLES_WITH_PROJECT.has(def.table))
    ) {
      columns.push('project_id');
      params.push(projectId);
    }
    const placeholders = params.map((_, index) => `$${index + 1}`);

    const { rows } = await db.query(
      `INSERT INTO ${ident(def.table)} (${columns.map(ident).join(', ')})
       VALUES (${placeholders.join(', ')})
       RETURNING *`,
      params,
    );

    await recordAudit({
      companyId: req.companyId,
      projectId,
      userId: req.user?.id,
      action: 'create',
      entityType: def.key,
      entityId: id,
      summary: `Created ${def.singular.toLowerCase()}`,
      metadata: { values },
      ip: req.ip,
    });

    const refs = await resolveRefs(def, rows);
    res.status(201).json({ row: rows[0], refs });
  }),
);

router.patch(
  '/:key/:id',
  asyncHandler(async (req, res) => {
    const def = getResource(req.params.key);
    if (!def) throw notFound('Unknown resource');
    if (def.readOnly) throw forbidden(`${def.singular} records are managed from their dedicated workspace`);
    if (!hasPermission(req, `${def.module}.edit`)) throw forbidden();
    if (isClientUser(req)) throw forbidden();

    const existing = await db.query(
      `SELECT * FROM ${ident(def.table)} WHERE id = $1 AND company_id = $2`,
      [req.params.id, req.companyId],
    );
    const row = existing.rows[0];
    if (!row) throw notFound();
    if (row.project_id) await assertProjectAccess(req, String(row.project_id));

    const body = (req.body ?? {}) as Record<string, unknown>;
    const values = buildValues(def, body, false);
    delete values.id;
    delete values.company_id;
    delete values.project_id;
    if (!Object.keys(values).length) throw badRequest('No editable fields were provided');

    const params: unknown[] = [];
    const sets = Object.entries(values).map(([key, value]) => {
      params.push(value);
      return `${ident(key)} = $${params.length}`;
    });
    if (def.hasUpdatedAt) sets.push('updated_at = now()');
    params.push(req.params.id, req.companyId);

    const { rows } = await db.query(
      `UPDATE ${ident(def.table)} SET ${sets.join(', ')}
        WHERE id = $${params.length - 1} AND company_id = $${params.length}
        RETURNING *`,
      params,
    );
    if (!rows[0]) throw notFound();

    await recordAudit({
      companyId: req.companyId,
      projectId: (row.project_id as string) ?? null,
      userId: req.user?.id,
      action: 'update',
      entityType: def.key,
      entityId: req.params.id,
      summary: `Updated ${def.singular.toLowerCase()}`,
      metadata: { changes: values },
      ip: req.ip,
    });

    const refs = await resolveRefs(def, rows);
    res.json({ row: rows[0], refs });
  }),
);

router.delete(
  '/:key/:id',
  asyncHandler(async (req, res) => {
    const def = getResource(req.params.key);
    if (!def) throw notFound('Unknown resource');
    if (def.readOnly) throw forbidden(`${def.singular} records are managed from their dedicated workspace`);
    if (!hasPermission(req, `${def.module}.delete`)) throw forbidden();
    if (isClientUser(req)) throw forbidden();

    const existing = await db.query(
      `SELECT * FROM ${ident(def.table)} WHERE id = $1 AND company_id = $2`,
      [req.params.id, req.companyId],
    );
    const row = existing.rows[0];
    if (!row) throw notFound();
    if (row.project_id) await assertProjectAccess(req, String(row.project_id));

    if (def.softDelete) {
      await db.query(
        `UPDATE ${ident(def.table)} SET deleted_at = now(), updated_at = now()
          WHERE id = $1 AND company_id = $2`,
        [req.params.id, req.companyId],
      );
    } else {
      await db.query(
        `DELETE FROM ${ident(def.table)} WHERE id = $1 AND company_id = $2`,
        [req.params.id, req.companyId],
      );
    }

    await recordAudit({
      companyId: req.companyId,
      projectId: (row.project_id as string) ?? null,
      userId: req.user?.id,
      action: def.softDelete ? 'archive' : 'delete',
      entityType: def.key,
      entityId: req.params.id,
      summary: `${def.softDelete ? 'Archived' : 'Deleted'} ${def.singular.toLowerCase()}`,
      ip: req.ip,
    });

    res.json({ deleted: true, softDelete: Boolean(def.softDelete) });
  }),
);

export default router;
