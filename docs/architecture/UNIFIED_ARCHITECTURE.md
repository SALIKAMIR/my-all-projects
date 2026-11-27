# Unified architecture

## What "unified" means here

The eleven applications share an engineering foundation, not a runtime. Each application
still builds, runs and deploys on its own; what they now share is a common location for
reusable source, a common integration contract, and a common set of validation tools.

```
┌────────────────────────────────────────────────────────────────────────────┐
│ applications/                                                              │
│  team  infra  shopping  school  hotel  gym  restaurant  event  inventory    │
│  crm  workforce                                                            │
│  each: frontend/ backend/ database/ public/ tests/ config/ docs/           │
└───────────────┬───────────────────────────────┬────────────────────────────┘
                │ file: dependencies            │ HTTP + registry
                ▼                               ▼
┌──────────────────────────────┐   ┌────────────────────────────────────────┐
│ shared/                      │   │ platform/                              │
│  packages/ (14 libraries)    │   │  integration/  registry (source of truth)│
│  ui/ (tokens + foundations)  │   │  identity/     signed service tokens    │
└──────────────────────────────┘   │  security/     origin, CSRF, headers    │
                                   │  api-gateway/  registry-driven routing  │
                                   │  event-system/ outbox + bus + relay     │
                                   │  configuration/env loading              │
                                   └────────────────────────────────────────┘
```

## Layers and rules

### Layer 1 — application source (`applications/<app>/`)

Owns business logic, domain schema, routes, UI and its own authentication boundary. An
application may import `shared/packages/*` and `platform/*`; it may **not** import another
application's source. Cross-application data is only reachable through that application's
authenticated API.

Inside an application:

| Directory | Responsibility | Constraint |
| --- | --- | --- |
| `frontend/` | browser source | no server secrets, no database drivers |
| `backend/` | HTTP handlers, services, repositories | authorization enforced per route |
| `database/` | migrations, schemas, seeds | owned exclusively by this application |
| `public/` | static assets | served as-is |
| `tests/` | unit / integration / e2e | separate from production source |
| `config/` | `env.example` | documented variables, never values |
| `docs/` | application documentation | describes actual behaviour |

Route → controller → service → repository separation is applied where the existing code
already had those seams. Where an application keeps a single-file router (Cloudflare
Workers with Hono, for example), route modules under `routes/` are the boundary and the
service layer is the shared domain module. No application was rewritten to satisfy a folder
diagram.

### Layer 2 — shared libraries (`shared/`)

Source-first TypeScript, no build step, consumed via `file:` dependencies. Only genuinely
duplicated, behaviour-identical code was extracted. Each shared package documents the
implementations it replaced.

What was deliberately **not** extracted:

- UI components: React 18 vs React 19 and Tailwind 3 vs Tailwind 4 across applications.
- Database query layers: each application uses a different driver (Prisma, Kysely, raw pg,
  `node:sqlite`, D1) with different transaction semantics.
- Authentication *implementations*: only the contracts, token hashing and session helpers
  are shared; each application keeps its own verifier because each has a different identity
  provider.
- Domain models: a hotel guest, a school guardian and a CRM contact are different business
  relationships even when they describe the same person.

### Layer 3 — platform services (`platform/`)

| Module | Responsibility | Consumed by |
| --- | --- | --- |
| `integration` | registry loading/validation, capability resolution, service client | gateway, tooling, validators |
| `identity` | service identity + HMAC-signed service tokens with expiry | gateway, event relay |
| `security` | same-origin enforcement, CSRF token checks, header sanitisation | gateway |
| `api-gateway` | registry-driven route resolution, forwarding, health aggregation | future edge entry point |
| `event-system` | transactional outbox, in-process bus, relay to subscribers | applications that publish events |
| `configuration` | environment loading with explicit required variables | platform services |

The platform is not deployed as a running service in this phase. It is the contract and
mechanism that applications will use when real integrations are implemented; nothing in it
pretends an integration exists.

### Layer 4 — infrastructure and tooling

`infrastructure/` records engine and deployment reality (`engines.json`, `targets.json`);
`tooling/` holds the scripts that keep the structure honest (import resolution, manifest
validation, registry validation, environment validation, shared typecheck, dependency
analysis, build/test runners, project export).

## Request flow (within an application)

```
browser → frontend api client (shared/packages/api-client)
        → application HTTP route
        → authentication middleware (verified session → principal)
        → authorization check (shared/packages/permissions + local policy)
        → controller → service → repository → application database
        → response envelope (shared/packages/contracts)
```

## Service-to-service flow (when an integration is implemented)

```
caller application
  → platform/integration service-client (resolves provider from registry)
  → platform/identity service token (HMAC, short expiry, audience = provider)
  → provider's authenticated API  → provider authorization (never bypassed)
  → response envelope
```

Two rules are structural rather than advisory:

1. The registry, not an environment variable or a hardcoded URL, decides where a provider
   lives.
2. A service token authenticates the *caller service*; it never grants a user permission it
   would not otherwise have. The provider still authorizes the request.

## Data flow and isolation

- One database per application, one owner per table (`database.scope`).
- No application holds credentials for another application's database.
- Shared entities are referenced by identity, not joined across databases.
- Tenant/organization scoping is enforced inside each application using its own claims.

## Failure boundaries

- A shared package failing to typecheck fails `tooling` validation, not an application build.
- An application without installed dependencies is reported as `skipped` by the build and
  test runners — never as passing.
- A registry error fails validation before any routing decision can be made from it.

## What is intentionally absent

- No unified dashboard, launcher or workspace UI.
- No single sign-on provider shared by all applications (each keeps its own authentication
  mode; the shared layer defines contracts, not an identity provider).
- No message broker: the event system is an outbox plus an in-process bus, which is what the
  current deployment targets can actually support.
