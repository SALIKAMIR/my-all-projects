import { Router } from 'express';
import { db } from '../../db/client.js';
import { env } from '../../config/env.js';
import { asyncHandler } from '../../lib/errors.js';
import { ALL_PERMISSIONS } from '../../lib/permissions.js';
import type { AuthUser, CompanySummary } from '../../types.js';

/**
 * Login-free workspace endpoint.
 *
 * This is deliberately not an authentication endpoint: it reports the local
 * workspace, the operational role currently being previewed and the seeded
 * people available for that preview. There is no credential exchange.
 */
const router = Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const company = req.company;
    const roles = company
      ? (
          await db.query<{ key: string; name: string; description: string | null; user_id: string; full_name: string }>(
            `SELECT r.key, r.name, r.description,
                    (SELECT cm.user_id FROM company_memberships cm
                      WHERE cm.company_id = r.company_id AND cm.role_id = r.id AND cm.status = 'active'
                      ORDER BY cm.created_at LIMIT 1) AS user_id,
                    (SELECT u.full_name FROM company_memberships cm
                       JOIN users u ON u.id = cm.user_id
                      WHERE cm.company_id = r.company_id AND cm.role_id = r.id AND cm.status = 'active'
                      ORDER BY cm.created_at LIMIT 1) AS full_name
               FROM roles r WHERE r.company_id = $1 AND r.key <> 'client_admin'
              ORDER BY r.is_system DESC, r.name`,
            [company.id],
          )
        ).rows.filter((role) => role.user_id)
      : [];

    const memberships = req.memberships ?? [];
    const user: AuthUser | null = req.user
      ? { ...req.user, mustChangePassword: false }
      : null;

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      user,
      company,
      memberships,
      permissions: [...(req.permissions ?? [])],
      permissionCatalog: ALL_PERMISSIONS,
      roles: roles.map((role) => ({
        key: role.key,
        name: role.name,
        description: role.description,
        userId: role.user_id,
        userName: role.full_name,
      })),
      activeRole: req.demoRole ?? null,
      mode: 'local',
      securityNotice:
        'Local demonstration workspace: there is no sign-in and role switching does not enforce security. Do not expose this server to a public network.',
      network: {
        host: env.host,
        publicExposureAllowed: env.allowPublicHost,
      },
      ai: {
        provider: env.ai.provider,
        configured: Boolean(env.ai.apiKey),
      },
    });
  }),
);

export default router;
