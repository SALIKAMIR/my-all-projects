import { db } from '../client.js';
import { runMigrations } from '../migrate.js';
import { SHOWCASE_PROJECTS } from './index.js';
import { loadProjectStructure, type StructureSummary } from './load-structure.js';
import { loadProjectRecords, type RecordSummary } from './load-records.js';
import { localizeShowcaseToInr } from './localize-inr.js';

export interface ShowcaseResult {
  companyId: string;
  projects: (StructureSummary & RecordSummary & { code: string; name: string; totalDrawings: number })[];
}

async function userIdByEmail(email: string): Promise<string | null> {
  const { rows } = await db.query<{ id: string }>('SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1', [email]);
  return rows[0]?.id ?? null;
}

/**
 * Idempotent showcase loader. Creates the four missing showcase projects and
 * completes the two that already exist. Existing records, identifiers and
 * geometry are never modified or deleted; only missing natural keys are added.
 */
export async function loadShowcase(companyId?: string): Promise<ShowcaseResult> {
  await runMigrations();

  let resolvedCompany = companyId;
  if (!resolvedCompany) {
    const { rows } = await db.query<{ id: string }>('SELECT id FROM companies ORDER BY created_at LIMIT 1');
    if (!rows[0]) throw new Error('No company workspace exists. Run `npm run db:seed` first.');
    resolvedCompany = rows[0].id;
  }

  const [admin, pm, architect, qs, site, finance] = await Promise.all([
    userIdByEmail('admin@essenziat.dev'),
    userIdByEmail('pm@essenziat.dev'),
    userIdByEmail('architect@essenziat.dev'),
    userIdByEmail('qs@essenziat.dev'),
    userIdByEmail('site@essenziat.dev'),
    userIdByEmail('finance@essenziat.dev'),
  ]);

  const users = { admin, pm, architect, qs, site, finance };
  const projects: ShowcaseResult['projects'] = [];

  for (const spec of SHOWCASE_PROJECTS) {
    const structure = await loadProjectStructure(resolvedCompany, spec, users);
    const records = await loadProjectRecords(resolvedCompany, structure.projectId, spec, users);
    const counted = await db.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM drawings WHERE project_id = $1 AND deleted_at IS NULL',
      [structure.projectId],
    );
    projects.push({
      ...structure,
      ...records,
      code: spec.code,
      name: spec.name,
      totalDrawings: Number(counted.rows[0]?.count ?? 0),
    });
    console.log(
      `[showcase] ${spec.code} ${spec.name}: ${structure.buildings} building(s) created, ` +
        `${structure.floors} floor(s) created, ${structure.drawings} drawing(s) created, ` +
        `${records.boqItems} BOQ item(s) added, ${records.dprs} DPR(s) added`,
    );
  }

  const localization = await localizeShowcaseToInr(resolvedCompany);
  if (!localization.skipped) {
    console.log(
      `[showcase] INR restatement: ${localization.projects} project(s), ${localization.boqItems} BOQ line(s), ` +
        `measured works ₹${localization.totalBoqValue.toLocaleString('en-IN')}`,
    );
  }

  return { companyId: resolvedCompany, projects };
}
