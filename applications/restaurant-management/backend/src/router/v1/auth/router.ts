import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '@esenziat/db';
import { getEnv } from '@esenziat/config';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { rateLimiter } from '../../../middlewares/rate-limit.js';
import { badRequestError, unauthorizedError } from '../../../error-handler.js';
import { equalizeTiming, isLegacyInsecureHash, verifyPassword } from '../../../auth/password.js';
import {
  createSession,
  listSessionsForUser,
  revokeAllSessionsForUser,
  revokeSessionByToken,
  revokeSessionForUser,
  SESSION_TTL_SECONDS,
} from '../../../auth/session.js';
import { clearedSessionCookie, readSessionCookie, sessionCookie } from '../../../auth/cookies.js';
import { permissionsForRole } from '../../../auth/rbac.js';

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(200),
});

interface UserRow {
  id: string;
  tenant_id: string;
  organization_id: string;
  branch_id: string | null;
  email: string;
  full_name: string | null;
  role: string;
  status: string;
}

function publicUser(user: UserRow) {
  return {
    id: user.id,
    tenantId: user.tenant_id,
    organizationId: user.organization_id,
    branchId: user.branch_id,
    email: user.email,
    fullName: user.full_name,
    roleSlug: user.role,
    status: user.status,
    permissions: permissionsForRole(user.role),
  };
}

function requestMeta(req: AuthenticatedRequest) {
  return {
    ip: req.ip ?? null,
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
  };
}

export function authRouter(): Router {
  const router = Router();

  // Login is rate-limited per client IP in addition to the global limiter.
  const loginLimiter = rateLimiter({
    windowMs: 60_000,
    maxRequests: Number(getEnv().ESENZIAT_LOGIN_RATE_LIMIT_MAX) || 10,
    keyGenerator: (req) => `login:${req.ip ?? 'unknown'}`,
  });

  router.get('/config', (_req, res) => {
    res.json({
      auth: 'session',
      loginPath: '/login',
      sessionMaxAgeSeconds: SESSION_TTL_SECONDS,
    });
  });

  router.post('/login', loginLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const body = loginSchema.parse(req.body);
      const email = body.email.toLowerCase();
      const db = getDb();

      // Email is globally unique in the schema; the session carries tenant/organization.
      const user = (await db
        .selectFrom('users')
        .select([
          'id',
          'tenant_id',
          'organization_id',
          'branch_id',
          'email',
          'full_name',
          'role',
          'status',
          'password_hash',
        ])
        .where('email', '=', email)
        .where('deleted_at', 'is', null)
        .executeTakeFirst()) as (UserRow & { password_hash: string | null }) | undefined;

      if (!user || !user.password_hash || isLegacyInsecureHash(user.password_hash)) {
        // Comparable work for unknown accounts and legacy placeholder hashes.
        await equalizeTiming(body.password);
        throw unauthorizedError('Invalid email or password');
      }

      const passwordOk = await verifyPassword(body.password, user.password_hash);
      if (!passwordOk) {
        throw unauthorizedError('Invalid email or password');
      }

      if (user.status !== 'active') {
        throw unauthorizedError('Invalid email or password');
      }

      const meta = requestMeta(req);
      const { token, expiresAt } = await createSession({
        userId: user.id,
        ip: meta.ip,
        userAgent: meta.userAgent,
      });

      await db.updateTable('users').set({ last_login_at: new Date() }).where('id', '=', user.id).execute();

      res.setHeader('Set-Cookie', sessionCookie(token));
      res.json({
        user: publicUser(user),
        session: { expiresAt: expiresAt.toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const token = readSessionCookie(req.headers.cookie);
      if (token) {
        await revokeSessionByToken(token);
      } else if (req.userId) {
        await revokeAllSessionsForUser(req.userId);
      }
      res.setHeader('Set-Cookie', clearedSessionCookie());
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.userId) throw unauthorizedError('Authentication required');

      if (req.user) {
        const user = req.user;
        res.json({
          user: {
            id: user.id,
            tenantId: user.tenantId,
            organizationId: user.organizationId,
            branchId: user.branchId,
            email: user.email,
            fullName: user.fullName,
            roleSlug: user.roleSlug,
            status: user.status,
            permissions: permissionsForRole(user.roleSlug),
          },
          session: { id: req.sessionId ?? null },
        });
        return;
      }

      // Development bypass identity (never reached in staging/production).
      const db = getDb();
      const user = (await db
        .selectFrom('users')
        .select(['id', 'tenant_id', 'organization_id', 'branch_id', 'email', 'full_name', 'role', 'status'])
        .where('id', '=', req.userId)
        .executeTakeFirst()) as UserRow | undefined;

      if (!user) {
        res.json({
          user: {
            id: req.userId,
            tenantId: req.tenantId ?? null,
            organizationId: req.organizationId ?? null,
            branchId: req.branchId ?? null,
            email: null,
            fullName: 'Development session',
            roleSlug: req.roleSlug ?? null,
            status: 'active',
            permissions: permissionsForRole(req.roleSlug),
          },
          session: { id: null },
          developmentBypass: true,
        });
        return;
      }

      res.json({ user: publicUser(user), session: { id: null }, developmentBypass: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/sessions', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.userId) throw unauthorizedError('Authentication required');
      const sessions = await listSessionsForUser(req.userId);
      res.json({
        items: sessions.map((session) => ({
          ...session,
          current: session.id === req.sessionId,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/sessions/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.userId) throw unauthorizedError('Authentication required');
      const sessionId = req.params.id;
      if (!sessionId) throw badRequestError('Session id is required');

      const revoked = await revokeSessionForUser(sessionId, req.userId);
      if (!revoked) throw badRequestError('Session not found');

      if (sessionId === req.sessionId) {
        res.setHeader('Set-Cookie', clearedSessionCookie());
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
