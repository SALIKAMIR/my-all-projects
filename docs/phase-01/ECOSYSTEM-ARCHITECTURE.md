# Ecosystem architecture

Status: describes the repository as it exists at this commit. Every statement is tagged
**[implemented]**, **[partial]**, **[designed]**, **[blocked]** or **[not verified]** so that
nothing aspirational reads as delivered.

## 1. The five dimensions

| Dimension | What it means here | Current state |
| --- | --- | --- |
| Independent products | 11 applications, each with its own business logic, data, auth boundary and release cycle | **[implemented]** source + ownership; **[partial]** release lifecycle |
| Unified platform | Shared contracts for identity, authorization, events, gateway, configuration | **[partial]** libraries and contracts exist; no running platform service |
| Engineering infrastructure | Validation, product discovery, CI, release records, sync | **[implemented]** validation + registry + local CI; **[designed]** staging/production deployment |
| Dynamic product ecosystem | Machine-readable registry discovered from per-product manifests | **[implemented]** |
| Company website | Premium public site generated from the registry | **[designed]** architecture + design direction; one registry-driven developer showcase exists |

The key structural property: **product count is data, never code.** Adding a product means
adding a directory with a manifest and running one generator. No website component, card
count, filter or internal tool holds a fixed product list.

## 2. Layer map (actual)

```
applications/<product>/                 ← product source, data ownership, auth boundary
  essenziat.product.json                ← product identity, lifecycle, visibility (NEW)
  frontend/  backend/  database/  tests/  config/  docs/
        │ imports                         │ HTTP + registry contracts
        ▼                                 ▼
shared/packages/*  shared/ui            platform/integration  platform/identity
                                        platform/security    platform/api-gateway
                                        platform/event-system platform/configuration
                                        platform/products    ← NEW: discovery + registry
        │
        ▼
tooling/  validation/  ci/  sync/       infrastructure/  (engines, deployment targets)
```

`platform/products` is deliberately dependency-free plain ESM. It must run before any
`npm install`, on any machine, with only Node — otherwise discovery becomes the fragile part
of the ecosystem.

## 3. Product metadata pipeline (implemented)

```
applications/*/essenziat.product.json        (authored, one per product)
        │  read + validate against schema v1
        │  cross-check: sync/projects.json · platform/integration/registry.json · package.json
        ▼
platform/products/build.mjs
        ├── platform/products/registry.json        internal registry (all fields)
        ├── platform/products/public-catalog.json  sanitised website catalogue
        └── showcase/products.js                   developer showcase projection
```

Validation rules enforced by the builder (see `PRODUCT-REGISTRY-SPECIFICATION.md`):

- stable `id` must exist in `sync/projects.json` and in the integration registry;
- `id` and `slug` are unique and kebab-case; `slug` is the future website route segment;
- lifecycle is one of six states, and `discontinued` cannot be public;
- public products need a tagline, a description and a valid brand colour;
- an `applications/*` directory without a manifest is a **hard failure** — undiscoverable
  products are a governance bug, not a warning;
- a manifest that looks like it contains a credential fails the build;
- committed artefacts must match the manifests (`--check` in `tooling/validation/validate-all.mjs`).

Public visibility is explicit in the manifest and independent of technical discovery. Discovery
never publishes anything.

## 4. Integration architecture (partial)

Applications integrate through capability contracts, not shared tables:

```
provider app ──publishes──▶ "hotel.reservation.confirmed"
consumer app ──consumes───▶ "revenue.invoices.read"
platform/integration ─────▶ resolves provider by namespace from the registry
platform/identity ────────▶ HMAC service token, short expiry, audience = provider
platform/security ────────▶ same-origin, CSRF, header sanitisation
platform/event-system ────▶ transactional outbox + in-process bus
```

Reality check: **no application currently calls another application.** Every integration is
`local-only`, one is `partial` (inventory logs events locally), and none is `live`. The
contracts and the registry exist; the transport is not wired end to end. This is stated in the
registry notes and repeated in the readiness matrix.

## 5. Engineering infrastructure (implemented / partial)

| Capability | Implementation | Status |
| --- | --- | --- |
| Import resolution, manifests, registry, env, shared typecheck | `tooling/validation/*.mjs` | **[implemented]** — 6 steps |
| Product registry integrity | `platform/products/build.mjs --check` | **[implemented]** |
| Local CI with release records | `tooling/ci/pipeline.mjs` | **[implemented]** |
| Hosted CI | `.github/workflows/ci.yml` | **[implemented]** config; **[not verified]** never executed on GitHub |
| Preview/staging/production deploy | — | **[designed]** only; not implemented |
| Health monitoring, rollback | — | **[designed]** only |
| Source synchronisation | `tooling/sync/agent.mjs` + logon task | **[implemented]**; agent supervision is a known weakness |

A CI pass is explicitly **not** a deployment. `tooling/ci/pipeline.mjs` writes a release record
with commit SHA, per-step outcome and duration; it never deploys, promotes or touches a
database (`db:*` scripts are out of scope by design).

## 6. Data architecture

One database per application, one owner per table (`database.scope`). No application holds
another's credentials, and shared entities are referenced by identity rather than joined
across databases.

| Engine | Products |
| --- | --- |
| PostgreSQL (PGlite fallback) | infrastructure-os, school-management, gym-management, workforce-hrm-pm |
| PostgreSQL (Prisma / Kysely) | event-venue-management, restaurant-management |
| Cloudflare D1 | luxury-hotel, revenue-crm |
| SQLite (`node:sqlite`) | inventory-management |
| None | team-management, shopping-web |

## 7. Failure boundaries

- A bad manifest fails validation before any generated artefact is written.
- A registry error fails the build before a routing decision can use it.
- A product whose dependencies are absent is `not-verified` in CI, never `passed`.
- An application that cannot authenticate in production fails closed (gym, restaurant).
- Product metadata failure cannot take down an application: the registry is build-time data.

## 8. Deliberate absences

- No shared runtime, dashboard, launcher or unified login across products.
- No message broker, container platform or Kubernetes layer; the deployment targets do not
  justify them.
- No public website yet — only the developer showcase, which is registry-driven.
- No automatic publication of discovered products.
