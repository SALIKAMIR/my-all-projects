import { v4 as uuidv4 } from 'uuid';
import type { Database } from '../db.js';

export interface Organization {
  id: string;
  tenant_id: string;
  name: string;
  slug: string;
  profile: Record<string, unknown> | null;
  tax_settings: Record<string, unknown> | null;
  fssai_details: Record<string, unknown> | null;
  public_ordering_enabled: boolean;
  status: string;
  settings: Record<string, unknown> | null;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export async function listOrganizations(db: Database, tenantId: string, filters?: { status?: string; search?: string }) {
  let query = db
    .selectFrom('organizations')
    .selectAll()
    .where('tenant_id', '=', tenantId)
    .where('deleted_at', '=', null);

  if (filters?.status) {
    query = query.where('status', '=', filters.status);
  }
  if (filters?.search) {
    query = query.where((eb) =>
      eb.or([
        eb('name', 'ilike', `%${filters.search}%`),
        eb('slug', 'ilike', `%${filters.search}%`),
      ]),
    );
  }

  return query.orderBy('created_at', 'desc').execute();
}

export async function getOrganizationById(db: Database, id: string) {
  const row = await db
    .selectFrom('organizations')
    .selectAll()
    .where('id', '=', id)
    .where('deleted_at', '=', null)
    .executeTakeFirst();
  return row as unknown as Organization | undefined;
}

export async function createOrganization(
  db: Database,
  input: {
    tenantId: string;
    name: string;
    slug: string;
    profile?: Record<string, unknown>;
    taxSettings?: Record<string, unknown>;
    fssaiDetails?: Record<string, unknown>;
    publicOrderingEnabled?: boolean;
  },
) {
  const id = uuidv4();
  await db
    .insertInto('organizations')
    .values({
      id,
      tenant_id: input.tenantId,
      name: input.name,
      slug: input.slug,
      profile: input.profile ?? null,
      tax_settings: input.taxSettings ?? null,
      fssai_details: input.fssaiDetails ?? null,
      public_ordering_enabled: input.publicOrderingEnabled ?? false,
      status: 'active',
      settings: null,
      created_at: new Date(),
      updated_at: new Date(),
      deleted_at: null,
    })
    .execute();

  return {
    id,
    tenant_id: input.tenantId,
    name: input.name,
    slug: input.slug,
    profile: input.profile ?? null,
    tax_settings: input.taxSettings ?? null,
    fssai_details: input.fssaiDetails ?? null,
    public_ordering_enabled: input.publicOrderingEnabled ?? false,
    status: 'active',
    settings: null,
    created_at: new Date(),
    updated_at: new Date(),
    deleted_at: null,
  };
}
