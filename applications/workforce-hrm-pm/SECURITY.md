# SECURITY.md - ESSENZIAT WORKSPACE

## 1. Multi-Tenant Isolation
- Every database query and business operation strictly validates the tenant's context (`organization_id`).
- Tenant context is extracted exclusively from validated authentication tokens (`req.user.organizationId`), never from client-controlled request bodies or query params.
- Database queries use PostgreSQL Row-Level Security (`SET LOCAL app.current_tenant_id = $1`) to guarantee zero cross-tenant data leakage.

## 2. Authentication & Passwords
- Passwords are encrypted using `bcryptjs` with high salt work factors (10+ rounds). Plaintext passwords are never stored.
- Secure, signed JSON Web Tokens (JWT) are used for stateless authenticated sessions with automatic expiration.

## 3. Predefined RBAC Matrix
- Access to every protected module (`/api/v1/payroll`, `/api/v1/employees`, `/api/v1/projects`) is guarded by role-based interceptor middleware (`requirePermission`).
- The 9 predefined roles have distinct permissions. For example, Clients are prohibited from viewing internal employee compensation or HR records.

## 4. API & Network Hardening
- Helmet headers are applied across all Express routes to prevent clickjacking, MIME sniffing, and cross-site scripting (XSS).
- Strict CORS policies restrict unauthorized external web origin requests.
