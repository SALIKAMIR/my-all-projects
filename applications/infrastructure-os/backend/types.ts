import type { Request } from 'express';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  jobTitle: string | null;
  avatarUrl: string | null;
  isSuperAdmin: boolean;
  mustChangePassword: boolean;
}

export interface AuthSession {
  id: string;
  activeCompanyId: string | null;
  csrfToken: string;
  expiresAt: Date;
}

export interface CompanySummary {
  id: string;
  name: string;
  roleKey: string;
  roleName: string;
  isSample: boolean;
  currency: string;
}

export interface ProjectRole {
  projectId: string;
  role: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
      session?: AuthSession;
      companyId?: string;
      company?: { id: string; name: string; currency: string; isSample: boolean; timezone: string };
      permissions?: Set<string>;
      memberships?: CompanySummary[];
      projectRoles?: ProjectRole[];
      /** Operational role being previewed in the local, login-free workspace. */
      demoRole?: string;
      requestId?: string;
    }
  }
}

export type AuthedRequest = Request & {
  user: AuthUser;
  session: AuthSession;
  companyId: string;
  permissions: Set<string>;
};
