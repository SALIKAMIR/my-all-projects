import { v4 as uuidv4 } from 'uuid';
import type { Database } from '../db.js';

export interface Branch {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  code: string | null;
  type: string;
  status: string;
  address: Record<string, unknown> | null;
  contact: Record<string, unknown> | null;
  operating_hours: Record<string, unknown> | null;
  service_areas: Record<string, unknown> | null;
  settings: Record<string, unknown> | null;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export async function listBranches(db: Database, organizationId: string) {
  return db
    .selectFrom('branches')
    .selectAll()
    .where('organization_id', '=', organizationId)
    .where('deleted_at', '=', null)
    .orderBy('created_at', 'desc')
    .execute();
}

export async function getBranchById(db: Database, id: string) {
  const row = await db
    .selectFrom('branches')
    .selectAll()
    .where('id', '=', id)
    .where('deleted_at', '=', null)
    .executeTakeFirst();
  return row as unknown as Branch | undefined;
}

export async function createBranch(
  db: Database,
  input: {
    organizationId: string;
    name: string;
    slug: string;
    code?: string;
    type?: string;
    address?: Record<string, unknown>;
    contact?: Record<string, unknown>;
    settings?: Record<string, unknown>;
  },
) {
  const org = await db
    .selectFrom('organizations')
    .select('tenant_id')
    .where('id', '=', input.organizationId)
    .executeTakeFirst();

  const tenantId = org?.tenant_id ?? '00000000-0000-0000-0000-000000000001';
  const id = uuidv4();
  await db
    .insertInto('branches')
    .values({
      id,
      tenant_id: tenantId,
      organization_id: input.organizationId,
      name: input.name,
      slug: input.slug,
      code: input.code ?? null,
      type: input.type ?? 'outlet',
      status: 'active',
      address: input.address ?? null,
      contact: input.contact ?? null,
      operating_hours: null,
      service_areas: null,
      settings: input.settings ?? null,
      created_at: new Date(),
      updated_at: new Date(),
      deleted_at: null,
    })
    .execute();

  return {
    id,
    organization_id: input.organizationId,
    name: input.name,
    slug: input.slug,
    code: input.code ?? null,
    type: input.type ?? 'outlet',
    status: 'active',
    address: input.address ?? null,
    contact: input.contact ?? null,
    operating_hours: null,
    service_areas: null,
    settings: input.settings ?? null,
    created_at: new Date(),
    updated_at: new Date(),
    deleted_at: null,
  };
}
