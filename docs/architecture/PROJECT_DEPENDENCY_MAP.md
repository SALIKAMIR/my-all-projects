# Project dependency map

Two distinct kinds of dependency exist in this ecosystem and they are kept separate:

1. **Build-time dependencies** — local `file:` references from an application to a shared
   package or platform module. These are resolved by the package manager and must never
   point at another application.
2. **Runtime integration dependencies** — declared capabilities an application consumes from
   another application over HTTP, recorded in `platform/integration/registry.json`.

## Build-time dependency graph

```
applications/workforce-hrm-pm/backend ──► shared/packages/authentication
applications/*/frontend                ──► (React, Vite, Tailwind — app-specific versions)
applications/*/backend                 ──► (Express/pg/Prisma/Kysely/D1 — app-specific)
shared/packages/api-client             ──► shared/packages/contracts, types
shared/packages/authorization          ──► shared/packages/permissions
shared/packages/authentication         ──► shared/packages/types
shared/packages/organization           ──► shared/packages/types
platform/api-gateway                   ──► platform/integration, platform/security, platform/identity
platform/integration                   ──► (none)
platform/identity                      ──► (none — node:crypto only)
platform/security                      ──► (none)
platform/event-system                  ──► (none)
platform/configuration                 ──► platform/identity
```

No application depends on another application. No shared package depends on an application.
`platform/integration` has no dependencies so it can be imported by every validator without
pulling a runtime in.

### Shared package consumption status

| Application | Shared package consumed | Status |
| --- | --- | --- |
| workforce-hrm-pm (backend) | `@essenziat/authentication` | integrated |
| all others | — | packages available, not yet adopted |

Adoption is deliberately incomplete rather than simulated: an application only declares a
`file:` dependency once its local implementation has been replaced and its own typecheck
passes. The remaining candidates (token hashing in school, logger in gym, API client in the
Vite frontends) are listed in each application's documentation as follow-up work.

## Runtime integration graph (declared, not implemented)

`A ──consumes──► B` means A declares a capability that B publishes. Today every edge is a
*declaration of intent backed by a real API surface*; no application calls another yet, and
the registry reports that honestly via `integrationStatus`.

```
infrastructure-os ──► workforce (employees), inventory (products)
school-management ──► workforce (employees), revenue (payments)
gym-management    ──► revenue (customers), workforce (employees)
restaurant        ──► inventory (stock), revenue (customers)
event-venue       ──► revenue (invoices), inventory (products)
hotel             ──► revenue (invoices), inventory (products)
inventory         ──► revenue (customers)
revenue-crm       ──► inventory (products), hotel (guests)
```

The graph is acyclic. `tooling/validation/validate-registry.mjs` rejects cycles, unknown
namespaces and consumed capabilities a provider does not declare, and
`tooling/validation/validate-integrations.mjs` additionally requires that any provider of a
consumed capability exposes an API base path and a health endpoint.

## Version drift between applications

`tooling/dependency-management/analyze-dependencies.mjs` reports 30 packages that differ in
version between applications. These are **not** unified: React 18/19, Tailwind 3/4,
lucide-react 0.x/1.x, `@types/node` 20/22/26 and vitest 2/5 are pinned per application
because upgrading a working product for cosmetic consistency is out of scope and unsafe.

Notable divergences and why they stay:

| Package | Divergence | Reason kept app-specific |
| --- | --- | --- |
| `react` | 18.3, 19.0, 19.2, 19.3 | Each application's component code and peer deps target its own major. |
| `tailwindcss` | 3.x, 4.x | v4 changes configuration and CSS entry semantics. |
| `typescript` | 5.3 – 5.9 | Compile-only; no runtime coupling. |
| `multer` | 1.4, 2.0 | infrastructure-os already migrated to 2.x; others have middleware built on 1.x. |
| `vitest` | 2.x, 5.x | Test runner API differences; no shared test package exists. |

## Lockfiles

Every application keeps a lockfile (`package-lock.json`, `bun.lock` for hotel and team,
`pnpm-lock.yaml` semantics for restaurant via pnpm filters). No lockfile was regenerated as
part of the restructuring except where an install was required to validate a build; those
installs used the existing lockfile.

## Dependency rules enforced by tooling

| Rule | Enforced by |
| --- | --- |
| Every local import resolves to a real file | `validate-imports.mjs` (1,117 files, 5,863 specifiers) |
| Every `file:` dependency target exists | `validate-manifests.mjs` |
| No duplicate package name across applications | `validate-manifests.mjs` |
| Every workspace directory exists | `validate-manifests.mjs` |
| Registry references resolve and stay acyclic | `validate-registry.mjs` |
| Consumed capabilities have a real provider API | `validate-integrations.mjs` |
| No un-ignored secret file, no undocumented variable | `validate-env.mjs` |
