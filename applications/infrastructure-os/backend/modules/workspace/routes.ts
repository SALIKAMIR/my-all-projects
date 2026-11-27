import { Router } from 'express';
import { z } from 'zod';
import { db, withTransaction } from '../../db/client.js';
import { badRequest } from '../../lib/errors.js';
import { sha256, uuid } from '../../lib/crypto.js';
import { accessibleProjectIds, requireAuth } from '../../middleware/auth.js';
import { asyncHandler } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const projectIds = await accessibleProjectIds(req);
    const projectFilter = projectIds ? ' AND t.project_id = ANY($2::uuid[])' : '';
    const params: unknown[] = [req.user!.id];
    if (projectIds) params.push(projectIds);

    const [tasks, approvals, milestones, documents, notifications, projects] = await Promise.all([
      db.query<Record<string, unknown>>(
        `SELECT t.id, t.name, t.status, t.progress, t.start_date, t.end_date, t.priority,
                p.id AS project_id, p.code AS project_code, p.name AS project_name
           FROM project_tasks t JOIN projects p ON p.id = t.project_id
          WHERE t.assignee_user_id = $1 AND t.deleted_at IS NULL AND t.status <> 'completed'${projectFilter}
          ORDER BY t.end_date LIMIT 15`,
        params,
      ),
      db.query<Record<string, unknown>>(
        `SELECT a.id, a.title, a.status, a.created_at, p.code AS project_code
           FROM approvals a LEFT JOIN projects p ON p.id = a.project_id
          WHERE a.company_id = $1 AND a.status = 'pending'
            AND EXISTS (SELECT 1 FROM approval_steps s WHERE s.approval_id = a.id
                         AND (s.approver_user_id = $2 OR s.approver_user_id IS NULL))
          ORDER BY a.created_at DESC LIMIT 10`,
        [req.companyId, req.user!.id],
      ),
      db.query<Record<string, unknown>>(
        `SELECT m.id, m.name, m.due_date, m.status, p.code AS project_code, p.id AS project_id
           FROM project_milestones m JOIN projects p ON p.id = m.project_id
          WHERE m.company_id = $1 AND m.status <> 'completed' AND m.due_date >= CURRENT_DATE
          ORDER BY m.due_date LIMIT 8`,
        [req.companyId],
      ),
      db.query<Record<string, unknown>>(
        `SELECT d.id, d.title, d.category, d.status, d.updated_at, d.project_id
           FROM documents d WHERE d.company_id = $1 AND d.deleted_at IS NULL
          ORDER BY d.updated_at DESC LIMIT 8`,
        [req.companyId],
      ),
      db.query<Record<string, unknown>>(
        `SELECT id, title, body, kind, link, read_at, created_at FROM notifications
          WHERE user_id = $1 ORDER BY created_at DESC LIMIT 8`,
        [req.user!.id],
      ),
      db.query<Record<string, unknown>>(
        `SELECT p.id, p.code, p.name, p.status, p.health, p.approved_budget, p.currency
           FROM projects p WHERE p.company_id = $1 AND p.deleted_at IS NULL
            ${projectIds ? 'AND p.id = ANY($2::uuid[])' : ''}
          ORDER BY p.created_at DESC LIMIT 8`,
        projectIds ? [req.companyId, projectIds] : [req.companyId],
      ),
    ]);

    res.json({
      tasks: tasks.rows,
      approvals: approvals.rows,
      milestones: milestones.rows,
      documents: documents.rows,
      notifications: notifications.rows,
      projects: projects.rows,
    });
  }),
);

router.get(
  '/backup/info',
  asyncHandler(async (req, res) => {
    if (!req.permissions?.has('company.edit') && !req.user?.isSuperAdmin) {
      res.status(403).json({ error: { code: 'forbidden', message: 'Company administration is required' } });
      return;
    }
    const tables = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
    );
    const counts: { table: string; rows: number }[] = [];
    for (const table of tables.rows) {
      if (!/^[a-z_]+$/.test(table.table_name)) continue;
      try {
        const result = await db.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM "${table.table_name}" WHERE company_id = $1`,
          [req.companyId],
        );
        counts.push({ table: table.table_name, rows: Number(result.rows[0]?.count ?? 0) });
      } catch {
        // Tables without company_id (permissions catalog, schema_migrations) are global.
      }
    }
    const migrations = await db.query<{ name: string; applied_at: string }>(
      'SELECT name, applied_at FROM schema_migrations ORDER BY name',
    );
    res.json({
      tables: counts,
      migrations: migrations.rows,
      engine: process.env.DATABASE_URL ? 'postgresql' : 'pglite',
      note: 'Restore is a validated merge: existing rows are never deleted or overwritten, and each restored row is checked before commit.',
    });
  }),
);

router.get(
  '/backup/export',
  asyncHandler(async (req, res) => {
    if (!req.permissions?.has('company.edit') && !req.user?.isSuperAdmin) {
      res.status(403).json({ error: { code: 'forbidden', message: 'Company administration is required' } });
      return;
    }
    const tables = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
    );
    const dump: Record<string, unknown> = {
      exportedAt: new Date().toISOString(),
      companyId: req.companyId,
      engine: process.env.DATABASE_URL ? 'postgresql' : 'pglite',
      schemaVersion: '012_automation_backup',
      tables: {} as Record<string, unknown[]>,
    };
    const target = dump.tables as Record<string, unknown[]>;
    for (const table of tables.rows) {
      if (!/^[a-z_]+$/.test(table.table_name)) continue;
      try {
        const result = await db.query(`SELECT * FROM "${table.table_name}" WHERE company_id = $1`, [req.companyId]);
        if (result.rows.length) target[table.table_name] = result.rows;
      } catch {
        // Skip global tables without company scoping.
      }
    }
    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'export',
      entityType: 'backup',
      entityId: req.companyId,
      summary: 'Exported company data backup',
      ip: req.ip,
    });
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="essenziat-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.send(JSON.stringify(dump, null, 2));
  }),
);

const restoreSchema = z.object({
  confirmation: z.literal('RESTORE'),
  sourceFile: z.string().trim().max(200).optional(),
  backup: z.object({
    exportedAt: z.string().optional(),
    companyId: z.string().uuid(),
    schemaVersion: z.string().optional(),
    tables: z.record(z.array(z.record(z.unknown()))),
  }),
});

/** Tables ordered so that referenced tables are restored before their children. */
async function restoreOrder(candidates: Set<string>): Promise<string[]> {
  const { rows } = await db.query<{ child: string; parent: string }>(
    `SELECT child.relname AS child, parent.relname AS parent
       FROM pg_constraint c
       JOIN pg_class child ON child.oid = c.conrelid
       JOIN pg_class parent ON parent.oid = c.confrelid
       JOIN pg_namespace n ON n.oid = child.relnamespace
      WHERE c.contype = 'f' AND n.nspname = 'public' AND child.relname <> parent.relname`,
  );
  const parents = new Map<string, Set<string>>();
  candidates.forEach((table) => parents.set(table, new Set()));
  rows.forEach((row) => {
    if (candidates.has(row.child) && candidates.has(row.parent)) parents.get(row.child)!.add(row.parent);
  });
  const ordered: string[] = [];
  const remaining = new Set(candidates);
  while (remaining.size) {
    const ready = [...remaining].filter((table) => [...(parents.get(table) ?? [])].every((parent) => ordered.includes(parent)));
    if (!ready.length) break;
    ready.forEach((table) => {
      ordered.push(table);
      remaining.delete(table);
    });
  }
  ordered.push(...remaining);
  return ordered;
}

type Row = Record<string, unknown>;

router.post(
  '/backup/restore',
  asyncHandler(async (req, res) => {
    if (!req.permissions?.has('company.edit') && !req.user?.isSuperAdmin) {
      res.status(403).json({ error: { code: 'forbidden', message: 'Company administration is required' } });
      return;
    }
    const body = restoreSchema.parse(req.body);
    if (body.backup.companyId !== req.companyId) {
      throw badRequest('This backup belongs to a different workspace and cannot be restored here.');
    }
    if (!Object.keys(body.backup.tables).length) throw badRequest('The backup contains no tables.');

    const catalog = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    const known = new Set(catalog.rows.map((row) => row.table_name));
    const warnings: string[] = [];
    const tables = Object.entries(body.backup.tables).filter(([table]) => {
      if (!known.has(table)) {
        warnings.push(`Skipped unknown table ${table}.`);
        return false;
      }
      return true;
    });
    const ordered = await restoreOrder(new Set(tables.map(([table]) => table)));
    const tableMap = new Map(tables);

    const counts: Record<string, number> = {};
    let restored = 0;
    let skipped = 0;

    await withTransaction(async (tx) => {
      for (const table of ordered) {
        const rows = tableMap.get(table) ?? [];
        if (!rows.length) continue;
        const columns = await tx.query<{ column_name: string }>(
          `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
          [table],
        );
        const validColumns = new Set(columns.rows.map((column) => column.column_name));
        if (!validColumns.has('company_id')) {
          warnings.push(`Skipped ${table}: it is not workspace-scoped.`);
          continue;
        }
        let inserted = 0;
        for (const row of rows as Row[]) {
          if (String(row.company_id ?? '') !== req.companyId) {
            skipped += 1;
            continue;
          }
          const keys = Object.keys(row).filter((key) => validColumns.has(key));
          if (!keys.length) {
            skipped += 1;
            continue;
          }
          const values = keys.map((key) => {
            const value = row[key];
            return value && typeof value === 'object' && !(value instanceof Date) ? JSON.stringify(value) : value;
          });
          const placeholders = keys.map((_, index) => `$${index + 1}`).join(',');
          const detail = 'ON CONFLICT DO NOTHING RETURNING 1';
          await tx.query('SAVEPOINT restore_row');
          try {
            const result = await tx.query(
              `INSERT INTO "${table}" (${keys.map((key) => `"${key}"`).join(',')}) VALUES (${placeholders}) ${detail}`,
              values,
            );
            await tx.query('RELEASE SAVEPOINT restore_row');
            if (!result.rows.length) {
              // Conflict: the row already existed and was left untouched.
              skipped += 1;
              continue;
            }
            inserted += 1;
            restored += 1;
          } catch (error) {
            await tx.query('ROLLBACK TO SAVEPOINT restore_row');
            await tx.query('RELEASE SAVEPOINT restore_row');
            skipped += 1;
            if (warnings.length < 40) {
              warnings.push(`Skipped a row in ${table}: ${(error as Error).message}`);
            }
          }
        }
        if (inserted) counts[table] = inserted;
      }
    });

    const checksum = sha256(JSON.stringify(body.backup.tables));
    await db.query(
      `INSERT INTO restore_runs (id, company_id, user_id, source_file, checksum, tables_restored, rows_restored, rows_skipped, warnings)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        uuid(),
        req.companyId,
        req.user!.id,
        body.sourceFile ?? null,
        checksum,
        Object.keys(counts).length,
        restored,
        skipped,
        JSON.stringify(warnings.slice(0, 40)),
      ],
    );
    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'restore',
      entityType: 'backup',
      entityId: req.companyId!,
      summary: `Validated backup restore: ${restored} row(s) added, ${skipped} skipped`,
      metadata: { checksum, sourceFile: body.sourceFile ?? null },
      ip: req.ip,
    });
    res.json({
      restored,
      skipped,
      tables: counts,
      warnings,
      checksum,
      note: 'Existing records are never deleted or overwritten. Conflicting ids are skipped.',
    });
  }),
);

export default router;
