# ARCHITECTURE.md - ESSENZIAT WORKSPACE

## 1. System Overview
ESSENZIAT WORKSPACE is a production-grade, unified multi-tenant Human Resource Management (HRM) and Project Management (PM) Software-as-a-Service (SaaS) platform designed with clean domain-driven separation, enterprise-grade security, and strict data isolation.

```
                      +---------------------------------------+
                      |       Client Applications            |
                      |  - Web SPA (React + Vite + TS)        |
                      |  - PWA / Mobile (Capacitor ready)     |
                      |  - Desktop (Electron ready)           |
                      +-------------------+-------------------+
                                          | HTTPS / WSS
                                          v
                      +---------------------------------------+
                      |          API Gateway / Express        |
                      |  - Helmet / CORS / Rate Limiter       |
                      |  - Tenant Context Extractor           |
                      |  - Auth & RBAC Interceptors           |
                      +-------------------+-------------------+
                                          |
                +-------------------------+-------------------------+
                |                         |                         |
                v                         v                         v
     +--------------------+    +--------------------+    +--------------------+
     |    HRM Engine      |    |   Project Engine   |    | Automation Engine  |
     | - Employee Dir     |    | - Kanban/Gantt/Scrum|   | - Workflow Triggers|
     | - Attendance/Shift |    | - Tasks & Milestones|   | - Condition Checks |
     | - Leave Approval   |    | - Timesheets/Costs |    | - Actions & Alerts |
     | - Indian Payroll   |    | - Resource Workload|    | - Real-time Push   |
     +---------+----------+    +----------+---------+    +----------+---------+
               |                          |                         |
               +--------------------------+-------------------------+
                                          |
                                          v
                      +---------------------------------------+
                      |         Data & Storage Layer          |
                      |  - PostgreSQL with Row-Level Security |
                      |  - Unified Identity & Tenant Model    |
                      |  - Redis/InMemory Queue & Event Bus   |
                      |  - S3 / Supabase Storage Adapters     |
                      +---------------------------------------+
```

## 2. Multi-Tenancy Architecture
- Strict row-level organization isolation: Every domain entity contains `organization_id`.
- Tenant context is extracted exclusively from validated authentication tokens and verified against user membership, never from untrusted client input.
- PostgreSQL Row-Level Security (RLS) is configured with `SET LOCAL app.current_tenant_id = $1` on database transactions to prevent accidental cross-tenant leaks.

## 3. Predefined Roles & Granular RBAC
Predefined roles:
1. Organization Owner (Super-admin of the tenant)
2. HR Manager (Full HR operations, recruitment, payroll access)
3. Project Manager (Project creation, task allocation, sprint planning)
4. Department Head (Department oversight, leave approvals, budget views)
5. Team Lead (Team tasks, reviews, shift swaps)
6. Finance Manager (Payroll execution, budgets, expenses, reimbursements)
7. Employee (Self-service, attendance, personal tasks, leave applications)
8. Client (Restricted external portal: project deliverables, milestones, approvals)
9. Guest (Explicitly sandboxed read-only resources)

## 4. UI/UX Design System
- Aesthetic: Modern Glassmorphic, minimal, dark charcoal background with high-contrast electric lime-yellow accents (`#D4FF00` / `#C6F000`).
- Dual theme support: Dark mode (primary default) and Clean Light mode.
- Contextual navigation with command palette (`Cmd/Ctrl + K`), dynamic role-tailored dashboards.
