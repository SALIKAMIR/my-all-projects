import { v4 as uuidv4 } from 'uuid';
import type { Database } from '../db.js';

export interface PlatformTenant {
  id: string;
  slug: string;
  name: string;
  status: 'active' | 'suspended' | 'deleted';
  settings: Record<string, unknown> | null;
  created_at: Date;
  updated_at: Date;
}

export async function listPlatformTenants(db: Database, filters: { status?: string; search?: string; limit?: number; offset?: number }) {
  let query = db.selectFrom('platform_tenants').selectAll();

  if (filters.status) {
    query = query.where('status', '=', filters.status);
  }
  if (filters.search) {
    query = query.where((eb) =>
      eb.or([
        eb('name', 'ilike', `%${filters.search}%`),
        eb('slug', 'ilike', `%${filters.search}%`),
      ]),
    );
  }

  const total = await query.select(db.func.countAll().as('count')).executeTakeFirst();
  const totalCount = Number(total?.count ?? 0);

  const rows = await query
    .orderBy('created_at', 'desc')
    .limit(filters.limit ?? 50)
    .offset(filters.offset ?? 0)
    .execute();

  return {
    items: rows as unknown as PlatformTenant[],
    totalCount,
  };
}

export async function getPlatformTenantById(db: Database, id: string) {
  const row = await db
    .selectFrom('platform_tenants')
    .selectAll()
    .where('id', '=', id)
    .executeTakeFirst();
  return row as unknown as PlatformTenant | undefined;
}

export async function createPlatformTenant(
  db: Database,
  input: { slug: string; name: string; settings?: Record<string, unknown> },
) {
  const id = uuidv4();
  await db
    .insertInto('platform_tenants')
    .values({
      id,
      slug: input.slug,
      name: input.name,
      status: 'active',
      settings: input.settings ?? null,
      created_at: new Date(),
      updated_at: new Date(),
    })
    .execute();
  return {
    id,
    slug: input.slug,
    name: input.name,
    status: 'active' as const,
    settings: input.settings ?? null,
    created_at: new Date(),
    updated_at: new Date(),
  };
}

export async function updatePlatformTenantStatus(
  db: Database,
  id: string,
  status: 'active' | 'suspended' | 'deleted',
  _updatedBy: string,
) {
  await db
    .updateTable('platform_tenants')
    .set({
      status,
      updated_at: new Date(),
    })
    .where('id', '=', id)
    .execute();
}
