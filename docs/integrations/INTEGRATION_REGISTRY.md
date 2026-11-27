# Integration registry

## Source of truth

`platform/integration/registry.json` — one entry per application. Nothing in an application
hardcodes another application's URL; the registry is loaded and validated by
`platform/integration/src/registry.ts` and consumed by the gateway, the service client, the
event relay and the validation tooling.

Each descriptor contains:

| Field | Meaning |
| --- | --- |
| `id` | Stable application identifier (also the workspace directory name) |
| `namespace` | Short capability namespace used as the prefix of every capability and event (`revenue`, `hotel`, …) |
| `name`, `version` | Human name and the application's own version |
| `workspace` | Path under `applications/` |
| `apiBasePath`, `healthPath` | Where the application's API and health endpoint live |
| `runtime` | `cloudflare-worker`, `node-express`, `vite-spa` |
| `auth.mode`, `auth.requiresOrganization` | Authentication model and whether a tenant context is mandatory |
| `database.scope`, `database.engine`, `database.ownedTables` | Database ownership |
| `capabilities` | What this application can serve to others |
| `consumes` | Capabilities this application needs from others |
| `publishes` | Domain events this application emits |
| `integrationStatus` | `live`, `partial` or `local-only` |
| `notes` | The exact truth about what is and is not wired |

## Current integration status

**No application currently exchanges data with another application.** Every entry reports
`local-only` except inventory, which reports `partial` because it already maintains an
internal `integration_events` table for its own cross-module logging.

This is intentional and is the honest state: capability declarations describe API surfaces
that exist and are authenticated, not calls that have been implemented.

| Application | Status | What exists | What is missing for a real integration |
| --- | --- | --- | --- |
| team-management | local-only | Public form endpoints with validation | Persistence; nothing to publish yet |
| infrastructure-os | local-only | Projects/procurement/vendors/finance/model read APIs | Outbound client calls, service-token verification |
| shopping-web | local-only | Static catalogue and showroom | No backend at all |
| school-management | local-only | Students/attendance/fees/staff APIs with tenant scoping | Inbound service authentication, outbound calls |
| luxury-hotel | local-only | Reservations/guests/rooms/dining APIs on D1 | Worker-to-service auth, outbound calls |
| gym-management | local-only | Members/memberships/attendance/staff APIs | Real production authentication (see security audit) |
| restaurant-management | local-only | Orders/menu/inventory/POS APIs | Production authentication, outbound calls |
| event-venue-management | local-only | Bookings/venues/clients/finance/vendors APIs | Outbound clients, service-token verification |
| inventory-management | partial | Products/stock/suppliers/warehouses/purchases APIs + internal event log | Authenticated inbound API for other applications |
| revenue-crm | local-only | Customers/companies/contacts/deals/invoices APIs | Outbound clients, inbound service auth |
| workforce-hrm-pm | local-only | Employees/departments/projects/timesheets APIs | Inbound service auth for other applications |

## Declared edges

| Consumer | Capability | Provider | Provider API |
| --- | --- | --- | --- |
| infrastructure-os | `workforce.employees.read` | workforce-hrm-pm | `/api/v1` |
| infrastructure-os | `inventory.products.read` | inventory-management | `/api` |
| school-management | `workforce.employees.read` | workforce-hrm-pm | `/api/v1` |
| school-management | `revenue.payments.read` | revenue-crm | `/api` |
| gym-management | `revenue.customers.read` | revenue-crm | `/api` |
| gym-management | `workforce.employees.read` | workforce-hrm-pm | `/api/v1` |
| restaurant-management | `inventory.stock.read` | inventory-management | `/api` |
| restaurant-management | `revenue.customers.read` | revenue-crm | `/api` |
| event-venue-management | `revenue.invoices.read` | revenue-crm | `/api` |
| event-venue-management | `inventory.products.read` | inventory-management | `/api` |
| luxury-hotel | `revenue.invoices.read` | revenue-crm | `/api` |
| luxury-hotel | `inventory.products.read` | inventory-management | `/api` |
| inventory-management | `revenue.customers.read` | revenue-crm | `/api` |
| revenue-crm | `inventory.products.read` | inventory-management | `/api` |
| revenue-crm | `hotel.guests.read` | luxury-hotel | `/api` |

The graph is acyclic; `resolveProviders()` rejects cycles, and validation fails if a
consumed capability is not declared by its provider or the provider exposes no API.

## Mechanisms provided (not yet exercised by applications)

| Mechanism | Module | Behaviour |
| --- | --- | --- |
| Registry resolution | `platform/integration/src/registry.ts` | Validates structure, unique ids/namespaces/scopes, provider resolution, cycles |
| Service client | `platform/integration/src/service-client.ts` | Resolves a provider from the registry, attaches a service token, enforces timeout and error envelope |
| Service identity | `platform/identity` | HMAC-signed tokens with issuer, audience, expiry, purpose; constant-time verification |
| Same-origin + CSRF | `platform/security` | Origin allowlist, double-submit CSRF checks, header sanitisation |
| Gateway routing | `platform/api-gateway` | Path → application resolution from the registry, forwarding, health aggregation |
| Event outbox | `platform/event-system` | Transactional outbox write, publish, relay with retry and subscription matching |

## Rules for adding a real integration

1. Provider declares the capability and exposes an authenticated endpoint using its own
   authorization rules.
2. Provider verifies the caller's service token (audience = provider) **and** applies its own
   authorization — a service token never grants user-level permission.
3. Consumer adds the capability to `consumes` and calls through
   `platform/integration/src/service-client.ts`; no direct database access, no hardcoded URL.
4. Both sides record the change in their application docs and update `integrationStatus`
   from `local-only` to `live` only after data actually crosses the boundary.
5. `npm run validate` must pass: a registry claim that is not backed by a provider API or a
   declared capability fails validation.
