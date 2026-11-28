import type { Request, Response } from 'express';
import type { Role } from '@prisma/client';
import { prisma } from '../../database/prisma.js';
import { env } from '../../config/env.js';
import { hashToken, randomToken } from '../../utils/crypto.js';
import { ROLE_PERMISSIONS } from '../../utils/permissions.js';

export function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'workspace';
}

export async function uniqueOrgSlug(name: string): Promise<string> {
  const base = slugify(name);
  let candidate = base;
  let suffix = 1;
  while (await prisma.organization.findUnique({ where: { slug: candidate } })) {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
  return candidate;
}

export async function createSession(userId: string, orgId: string | null, req: Request, res: Response) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + env.sessionDays * 24 * 60 * 60 * 1000);
  const session = await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      orgId,
      expiresAt,
      ip: req.ip,
      userAgent: req.header('user-agent')?.slice(0, 250) ?? null,
    },
  });
  res.cookie(env.sessionCookie, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProduction,
    path: '/',
    expires: expiresAt,
  });
  return session;
}

export function clearSessionCookie(res: Response) {
  // Match the attributes used when the cookies were issued so every browser clears them.
  const httpOnlyOptions = { path: '/', sameSite: 'lax' as const, secure: env.isProduction };
  res.clearCookie(env.sessionCookie, { ...httpOnlyOptions, httpOnly: true });
  res.clearCookie(env.csrfCookie, { ...httpOnlyOptions, httpOnly: false });
}

export type OrganizationSummary = { id: string; name: string; slug: string; role: Role };

export async function loadSessionUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      phone: true,
      jobTitle: true,
      avatarUrl: true,
      createdAt: true,
      memberships: {
        where: { status: 'ACTIVE' },
        select: { orgId: true, role: true, organization: { select: { id: true, name: true, slug: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!user) return null;
  const organizations: OrganizationSummary[] = user.memberships.map((m) => ({
    id: m.organization.id,
    name: m.organization.name,
    slug: m.organization.slug,
    role: m.role,
  }));
  return { user, organizations };
}

export async function organizationContext(orgId: string, role: Role) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  return { organization: org, permissions: ROLE_PERMISSIONS[role] ?? [] };
}
