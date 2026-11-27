import { db, type SqlClient } from '../db/client.js';
import { uuid } from './crypto.js';

export interface AuditInput {
  companyId?: string | null;
  projectId?: string | null;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

export async function recordAudit(input: AuditInput, client: SqlClient = db): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (id, company_id, project_id, user_id, action, entity_type, entity_id, summary, metadata, ip)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      uuid(),
      input.companyId ?? null,
      input.projectId ?? null,
      input.userId ?? null,
      input.action,
      input.entityType,
      input.entityId ?? null,
      input.summary ?? null,
      JSON.stringify(input.metadata ?? {}),
      input.ip ?? null,
    ],
  );
}

