import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UserSessionPayload, RoleName, ResourceModule, PermissionAction } from '@essenziat/workforce-shared';
import { resolveSigningSecret } from '@essenziat/authentication';
import { hasPermission } from './rbac';

const isProduction = process.env.NODE_ENV === 'production';

/**
 * No hardcoded fallback: production refuses to start without a strong secret and
 * development uses an ephemeral one instead of a shared default.
 */
const JWT_SECRET = resolveSigningSecret('JWT_SECRET', process.env.JWT_SECRET, {
  isProduction,
  allowEphemeral: !isProduction,
});

export interface AuthenticatedRequest extends Request {
  user?: UserSessionPayload;
  organizationId?: string;
}

export function generateToken(payload: UserSessionPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication token required' },
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as UserSessionPayload;
    req.user = decoded;
    req.organizationId = decoded.organizationId; // Enforce validated tenant context
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: { code: 'INVALID_TOKEN', message: 'Token is invalid or expired' },
    });
  }
}

export function requirePermission(module: ResourceModule, action: PermissionAction) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      });
    }

    const authorized = hasPermission(req.user.role, module, action);
    if (!authorized) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: `Role ${req.user.role} lacks permission to ${action} ${module}`,
        },
      });
    }

    next();
  };
}
