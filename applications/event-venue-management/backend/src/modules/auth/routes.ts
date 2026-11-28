import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { env } from '../../config/env.js';
import { requireAuth, auth } from '../../middleware/auth.js';
import { issueCsrfToken } from '../../middleware/csrf.js';
import { rateLimit } from '../../middleware/rateLimit.js';
import { ApiError, asyncHandler } from '../../utils/http.js';
import { hashPassword, hashToken, randomToken, verifyPassword } from '../../utils/crypto.js';
import { writeAudit } from '../../utils/audit.js';
import { isEmailConfigured, sendPasswordResetEmail } from '../../utils/email.js';
import { clearSessionCookie, createSession, loadSessionUser, organizationContext, uniqueOrgSlug } from './service.js';

export const authRouter = Router();

const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address');
const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128)
  .regex(/[a-zA-Z]/, 'Include at least one letter')
  .regex(/[0-9]/, 'Include at least one number');

const authLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 30 });

/**
 * A valid bcrypt hash used when the email is unknown, so a failed login costs the same
 * work whether or not the account exists. This removes the obvious timing oracle that
 * would otherwise let an attacker enumerate registered emails.
 */
const DUMMY_PASSWORD_HASH = '$2a$11$HVbAy1lbVdldnYPjc4OWRObqj/.HuLZRurxBQAX4PYSyU/LmiRy.i';

authRouter.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        organizationName: z.string().trim().min(2, 'Organization name is required').max(80),
        name: z.string().trim().min(2, 'Your name is required').max(80),
        email: emailSchema,
        password: passwordSchema,
        currency: z.string().trim().length(3).optional(),
      })
      .parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) throw ApiError.conflict('An account with this email already exists.');

    const slug = await uniqueOrgSlug(body.organizationName);
    const passwordHash = await hashPassword(body.password);

    const result = await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name: body.organizationName,
          slug,
          currency: body.currency ?? 'USD',
          currencySymbol: body.currency === 'EUR' ? '€' : body.currency === 'GBP' ? '£' : '$',
          taxRate: 0,
          timezone: 'UTC',
        },
      });
      const user = await tx.user.create({
        data: { email: body.email, name: body.name, passwordHash, emailVerifiedAt: null },
      });
      await tx.membership.create({ data: { orgId: organization.id, userId: user.id, role: 'OWNER' } });
      await tx.notificationPreference.create({ data: { userId: user.id, orgId: organization.id } });
      await tx.activityLog.create({
        data: {
          orgId: organization.id,
          userId: user.id,
          action: 'organization.created',
          entityType: 'organization',
          entityId: organization.id,
          summary: `${user.name} created the organization ${organization.name}`,
        },
      });
      return { organization, user };
    });

    await createSession(result.user.id, result.organization.id, req, res);
    const csrfToken = issueCsrfToken(res);
    res.status(201).json({
      csrfToken,
      user: { id: result.user.id, name: result.user.name, email: result.user.email },
      organization: { id: result.organization.id, name: result.organization.name, slug: result.organization.slug },
    });
  }),
);

authRouter.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = z
      .object({ email: emailSchema, password: z.string().min(1, 'Password is required') })
      .parse(req.body);

    const user = await prisma.user.findUnique({ where: { email: body.email } });
    // Always perform one bcrypt comparison and return the same message for both failure modes.
    const passwordMatches = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !passwordMatches) {
      throw new ApiError(401, 'Email or password is incorrect.', 'INVALID_CREDENTIALS');
    }

    const membership = await prisma.membership.findFirst({
      where: { userId: user.id, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });
    if (!membership) throw ApiError.forbidden('Your account is not linked to an active organization.');

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });
    await createSession(user.id, membership.orgId, req, res);
    const csrfToken = issueCsrfToken(res);
    await writeAudit({
      orgId: membership.orgId,
      userId: user.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      summary: `${user.name} signed in`,
      ip: req.ip,
    });
    res.json({ csrfToken, user: { id: user.id, name: user.name, email: user.email } });
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const raw = req.cookies?.[env.sessionCookie];
    if (raw) await prisma.session.deleteMany({ where: { tokenHash: hashToken(raw) } });
    clearSessionCookie(res);
    res.json({ ok: true });
  }),
);

authRouter.get(
  '/session',
  asyncHandler(async (req, res) => {
    const csrfToken = issueCsrfToken(res);
    const raw = req.cookies?.[env.sessionCookie];
    if (!raw) return res.json({ authenticated: false, csrfToken });

    const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(raw) } });
    if (!session || session.expiresAt.getTime() < Date.now()) {
      if (session) {
        await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
        clearSessionCookie(res);
      }
      return res.json({ authenticated: false, csrfToken });
    }
    const loaded = await loadSessionUser(session.userId);
    if (!loaded || loaded.organizations.length === 0) return res.json({ authenticated: false, csrfToken });

    const requested = String(req.header('x-org-id') ?? session.orgId ?? loaded.organizations[0].id);
    const active = loaded.organizations.find((o) => o.id === requested) ?? loaded.organizations[0];
    const { organization, permissions } = await organizationContext(active.id, active.role);

    res.json({
      authenticated: true,
      csrfToken,
      user: loaded.user,
      organizations: loaded.organizations,
      activeOrganizationId: active.id,
      role: active.role,
      permissions,
      organization,
    });
  }),
);

authRouter.patch(
  '/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = z
      .object({
        name: z.string().trim().min(2).max(80).optional(),
        phone: z.string().trim().max(40).nullish(),
        jobTitle: z.string().trim().max(80).nullish(),
      })
      .parse(req.body);
    const user = await prisma.user.update({
      where: { id: ctx.userId },
      data: { name: body.name, phone: body.phone ?? undefined, jobTitle: body.jobTitle ?? undefined },
      select: { id: true, name: true, email: true, phone: true, jobTitle: true },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'user.profile.updated',
      entityType: 'user',
      entityId: ctx.userId,
      summary: `${user.name} updated their profile`,
    });
    res.json({ user });
  }),
);

authRouter.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = z
      .object({ currentPassword: z.string().min(1), newPassword: passwordSchema })
      .parse(req.body);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: ctx.userId } });
    if (!(await verifyPassword(body.currentPassword, user.passwordHash))) {
      throw new ApiError(400, 'Your current password is incorrect.', 'INVALID_PASSWORD');
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(body.newPassword) },
    });
    // Invalidate every other session for this user.
    await prisma.session.deleteMany({ where: { userId: user.id, NOT: { id: ctx.sessionId } } });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'user.password.changed',
      entityType: 'user',
      entityId: ctx.userId,
      summary: `${user.name} changed their password`,
    });
    res.json({ ok: true });
  }),
);

authRouter.post(
  '/forgot-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = z.object({ email: emailSchema }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    const emailConfigured = isEmailConfigured();
    const exposeDevelopmentLink = env.logResetLinks && !emailConfigured;

    let resetUrl: string | null = null;
    if (user && (emailConfigured || exposeDevelopmentLink)) {
      // Only the newest link stays valid: issuing a reset invalidates earlier links.
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
      const token = randomToken(32);
      const tokenHash = hashToken(token);
      await prisma.passwordResetToken.create({
        data: {
          tokenHash,
          userId: user.id,
          expiresAt: new Date(Date.now() + env.passwordResetMinutes * 60 * 1000),
        },
      });
      resetUrl = `${env.appPublicUrl}/reset-password?token=${encodeURIComponent(token)}`;

      if (emailConfigured) {
        // Deliver off the request path so provider latency is not added to the generic
        // 200 response. A failed delivery removes the unusable token. Do not log the
        // reset URL or token: the provider is the only delivery channel in production.
        void sendPasswordResetEmail({
          to: user.email,
          name: user.name,
          resetUrl,
          expiresInMinutes: env.passwordResetMinutes,
        }).catch(async (error: unknown) => {
          console.error('[auth] Password reset email delivery failed:', (error as Error).message);
          await prisma.passwordResetToken.deleteMany({ where: { tokenHash } }).catch(() => undefined);
        });
      } else if (exposeDevelopmentLink) {
        console.info(`[auth] Password reset link for ${user.email}: ${resetUrl}`);
      }
    }

    // Always 200: never reveal whether an account exists.
    res.json({
      ok: true,
      message: emailConfigured
        ? 'If an account exists for that email, a reset link has been sent.'
        : 'If an account exists for that email, a reset link has been created.',
      emailDeliveryConfigured: emailConfigured,
      developmentResetUrl: exposeDevelopmentLink ? resetUrl : null,
      resetExpiresInMinutes: env.passwordResetMinutes,
    });
  }),
);

authRouter.post(
  '/reset-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = z
      .object({ token: z.string().min(10), password: passwordSchema })
      .parse(req.body);
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(body.token) },
    });
    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new ApiError(400, 'This reset link is invalid or has expired.', 'INVALID_RESET_TOKEN');
    }
    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash: await hashPassword(body.password) },
      }),
      // Every outstanding reset link becomes invalid after a successful reset.
      prisma.passwordResetToken.deleteMany({ where: { userId: record.userId } }),
      prisma.session.deleteMany({ where: { userId: record.userId } }),
    ]);
    res.json({ ok: true });
  }),
);
