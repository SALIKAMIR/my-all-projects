# Platform core assessment and roadmap

The platform exists to stop every new product from rebuilding identity, permissions, API
contracts and operational plumbing. This document separates what is real from what is planned.

## 1. Module assessment

| Module | Lines | Real behaviour | Used by | Status |
| --- | --- | --- | --- | --- |
| `platform/integration` | registry loader + service client | schema validation, capability→provider resolution, cycle detection, typed service calls | gateway, tooling, validators | **[implemented]** library |
| `platform/identity` | 107 | HMAC service tokens (issuer, audience, expiry), constant-time verify, header helper | nobody yet | **[implemented]** library |
| `platform/security` | 113 | origin normalisation, same-origin assertion, HMAC CSRF tokens, security headers, proxy header sanitisation | gateway | **[implemented]** library |
| `platform/api-gateway` | 135 | registry-driven path resolution (`/apps/<id>/…`), forwarding, health aggregation | nobody yet | **[implemented]** library |
| `platform/event-system` | 129 | in-memory outbox, in-process bus, exponential retry, relay loop | nobody yet | **[implemented]** library |
| `platform/configuration` | 74 | zod env schema, origin parsing, fail-fast config loading | platform services | **[implemented]** library |
| `platform/products` | new | manifest discovery, validation, registry + public catalogue generation | tooling, CI, showcase | **[implemented]** |

These are genuine implementations, not placeholder exports — but **no product imports them at
runtime**. The integration status for every application is `local-only` (one `partial`), which
the registry states explicitly. The platform is a contract layer awaiting its first consumer.

## 2. Why nothing is centralised further

Duplication was reviewed and deliberately kept where the implementations differ:

- **UI components** — React 18 vs 19 and Tailwind 3 vs 4 across products; extracting now would
  force version alignment with no user benefit.
- **Query layers** — Prisma, Kysely, raw `pg`, `node:sqlite`, D1 have different transaction and
  migration semantics.
- **Authentication implementations** — each product has a different identity provider; only
  contracts and token/session helpers are shared. Forcing one verifier would be a rewrite.
- **Domain models** — a hotel guest, a school guardian and a CRM contact are different business
  relationships even when they describe the same person.

The rule applied: extract when behaviour is identical, not when names are similar.

## 3. Roadmap

### Phase A — make the platform consumable (next)

1. Ship `platform/identity` + `platform/security` as a real internal service (single small
   Node/Bun deployment) that issues and verifies service tokens.
2. Publish one read-only capability endpoint in a provider product (recommended:
   `inventory.products.read` from inventory-management, the only product with a partial
   integration), authenticated by service token.
3. Consume it from one caller (recommended: event-venue-management) through
   `platform/integration`'s service client, with the provider still authorising the caller.
4. Record the first `live` integration in `registry.json` only after it is exercised.

### Phase B — tenancy and permissions

5. Promote `shared/packages/organization` + `permissions` contracts into a documented permission
   model (resource.action.scope) that products implement locally.
6. Add RLS migrations for the remaining multi-tenant PostgreSQL products, starting with
   workforce-hrm-pm (largest blast radius).

### Phase C — operations

7. Event relay backed by a durable outbox table per product instead of the in-memory outbox.
8. Audit stream (`shared/packages/audit`) wired to a single append-only store.
9. Notification delivery (`shared/packages/notifications`) with one provider, opt-in per product.

### Explicitly out of scope for now

Message broker (Kafka/RabbitMQ), service mesh, Kubernetes, a unified UI shell, and shared
single sign-on across all products. The current deployment targets and product count do not
justify them, and each would add operational cost without removing a current blocker.

## 4. Success criteria for the platform

- A new product can authenticate a service caller and consume one capability without writing
  its own token format.
- `registry.json` contains at least one `live` integration that has an executed test.
- No product imports another product's source (already enforced by import validation).
- Adding a product still requires zero platform changes — only a manifest and its own code.
