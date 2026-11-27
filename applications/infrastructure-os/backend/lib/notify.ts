import { db, type SqlClient } from '../db/client.js';
import { uuid } from './crypto.js';

export async function createNotification(
  input: {
    companyId: string;
    userId: string;
    title: string;
    body?: string;
    kind?: 'info' | 'success' | 'warning' | 'critical' | 'approval';
    link?: string;
  },
  client: SqlClient = db,
): Promise<void> {
  await client.query(
    `INSERT INTO notifications (id, company_id, user_id, title, body, kind, link)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      uuid(),
      input.companyId,
      input.userId,
      input.title,
      input.body ?? null,
      input.kind ?? 'info',
      input.link ?? null,
    ],
  );
}
