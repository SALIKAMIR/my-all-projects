/**
 * Secure first-administrator provisioning for ESSENZIAT RESTAURANT OS.
 *
 * Usage (preferred: password supplied through the environment so it never appears in
 * shell history or process listings):
 *
 *   ESENZIAT_DATABASE_URL=postgres://... \
 *   ESENZIAT_ADMIN_PASSWORD='<strong password>' \
 *   pnpm --filter esenziat-server db:provision-admin \
 *     --email owner@restaurant.example --name "Owner Name" \
 *     --tenant-slug my-restaurant --organization-name "My Restaurant"
 *
 * This is a deployment/CLI operation only. There is deliberately no public API route
 * that can create an administrator.
 */
import { randomUUID } from 'node:crypto';
import { getDb, shutdownDb } from '@esenziat/db';
import { hashPassword, validatePasswordStrength } from '../src/auth/password.js';
import { ORGANIZATION_OWNER } from '@esenziat/config';

interface Args {
  email?: string;
  name?: string;
  password?: string;
  tenantSlug?: string;
  tenantName?: string;
  tenantId?: string;
  organizationName?: string;
  organizationId?: string;
  updatePassword: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { updatePassword: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
      i += 1;
      return value;
    };

    switch (flag) {
      case '--email':
        args.email = next();
        break;
      case '--name':
        args.name = next();
        break;
      case '--password':
        args.password = next();
        break;
      case '--tenant-slug':
        args.tenantSlug = next();
        break;
      case '--tenant-name':
        args.tenantName = next();
        break;
      case '--tenant-id':
        args.tenantId = next();
        break;
      case '--organization-name':
        args.organizationName = next();
        break;
      case '--organization-id':
        args.organizationId = next();
        break;
      case '--update-password':
        args.updatePassword = true;
        break;
      case '--help':
      case '-h':
        printUsage();
        process.exit(0);
        break;
      default:
        throw new Error(`Unknown argument: ${flag}`);
    }
  }
  return args;
}

function printUsage(): void {
  console.log(
    [
      'Provision the first ESSENZIAT RESTAURANT OS administrator.',
      '',
      'Required:',
      '  --email <email>                 Administrator email (login identifier)',
      '  ESENZIAT_ADMIN_PASSWORD env     Strong password (or --password, discouraged)',
      '',
      'Optional:',
      '  --name <full name>              Display name (default: Administrator)',
      '  --tenant-slug <slug>            Tenant slug (default: essenziat)',
      '  --tenant-name <name>            Tenant display name (default: slug)',
      '  --tenant-id <uuid>              Existing tenant id',
      '  --organization-name <name>      Organization name (default: Default Restaurant)',
      '  --organization-id <uuid>        Existing organization id',
      '  --update-password               Reset the password of an existing administrator',
      '',
      'The command is idempotent for tenant/organization creation. It never logs the password.',
    ].join('\n'),
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const env = process.env.ESENZIAT_ENV ?? 'development';

  if (!args.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.email)) {
    throw new Error('A valid --email is required');
  }

  const password = process.env.ESENZIAT_ADMIN_PASSWORD ?? args.password;
  if (!password) {
    throw new Error('Set ESENZIAT_ADMIN_PASSWORD (recommended) or pass --password');
  }

  const policy = validatePasswordStrength(password);
  if (!policy.valid) {
    throw new Error(`Password does not meet the security policy: ${policy.errors.join('; ')}`);
  }

  const email = args.email.trim().toLowerCase();
  const name = (args.name ?? 'Administrator').trim() || 'Administrator';
  const tenantSlug = (args.tenantSlug ?? 'essenziat').trim().toLowerCase();
  const tenantName = (args.tenantName ?? tenantSlug).trim();
  const organizationName = (args.organizationName ?? 'Default Restaurant').trim();

  const db = getDb();
  const now = new Date();
  const passwordHash = await hashPassword(password);

  const result = await db.transaction().execute(async (trx) => {
    let tenant = args.tenantId
      ? await trx.selectFrom('platform_tenants').selectAll().where('id', '=', args.tenantId).executeTakeFirst()
      : await trx.selectFrom('platform_tenants').selectAll().where('slug', '=', tenantSlug).executeTakeFirst();

    if (!tenant) {
      const id = randomUUID();
      await trx
        .insertInto('platform_tenants')
        .values({
          id,
          slug: tenantSlug,
          name: tenantName,
          status: 'active',
          settings: null,
          created_at: now,
          updated_at: now,
        })
        .execute();
      tenant = { id, slug: tenantSlug, name: tenantName, status: 'active' } as Record<string, unknown>;
    }

    let organization = args.organizationId
      ? await trx
          .selectFrom('organizations')
          .selectAll()
          .where('id', '=', args.organizationId)
          .where('tenant_id', '=', tenant.id as string)
          .executeTakeFirst()
      : await trx
          .selectFrom('organizations')
          .selectAll()
          .where('tenant_id', '=', tenant.id as string)
          .where('name', '=', organizationName)
          .executeTakeFirst();

    if (!organization) {
      const id = randomUUID();
      await trx
        .insertInto('organizations')
        .values({
          id,
          tenant_id: tenant.id as string,
          name: organizationName,
          // Organization slugs are globally unique in the schema, so namespace by tenant.
          slug:
            `${tenantSlug}-${organizationName}`
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-+|-+$/g, '')
              .slice(0, 90) || `org-${id.slice(0, 8)}`,
          status: 'active',
          settings: null,
          created_at: now,
          updated_at: now,
        })
        .execute();
      organization = { id, tenant_id: tenant.id, name: organizationName } as Record<string, unknown>;
    }

    const existing = await trx.selectFrom('users').selectAll().where('email', '=', email).executeTakeFirst();

    if (existing) {
      if (!args.updatePassword) {
        throw new Error('A user with this email already exists. Re-run with --update-password to reset it.');
      }
      await trx
        .updateTable('users')
        .set({
          password_hash: passwordHash,
          role: ORGANIZATION_OWNER,
          status: 'active',
          tenant_id: tenant.id as string,
          organization_id: organization.id as string,
          deleted_at: null,
          updated_at: now,
        })
        .where('id', '=', existing.id as string)
        .execute();
      // Every prior session is invalid after a credential reset.
      await trx
        .updateTable('user_sessions')
        .set({ revoked_at: now })
        .where('user_id', '=', existing.id as string)
        .where('revoked_at', 'is', null)
        .execute();
      return { userId: existing.id as string, organizationId: organization.id as string, created: false };
    }

    const userId = randomUUID();
    await trx
      .insertInto('users')
      .values({
        id: userId,
        tenant_id: tenant.id as string,
        organization_id: organization.id as string,
        branch_id: null,
        email,
        password_hash: passwordHash,
        full_name: name,
        phone: null,
        role: ORGANIZATION_OWNER,
        status: 'active',
        last_login_at: null,
        settings: null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      })
      .execute();

    return { userId, organizationId: organization.id as string, created: true };
  });

  console.log(
    `[provision-admin] ${result.created ? 'created' : 'updated'} administrator ${email} ` +
      `(user=${result.userId}, organization=${result.organizationId}, env=${env})`,
  );
}

main()
  .catch((err) => {
    console.error(`[provision-admin] failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await shutdownDb().catch(() => undefined);
  });
