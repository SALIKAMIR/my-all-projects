# Integration roadmap

## 1. Current reality

Every product declares capability contracts in `platform/integration/registry.json`. None of
them calls another product. The table below is generated from the registry's own
`integrationStatus` field, not from intent.

| Product | Status | Provides | Consumes |
| --- | --- | --- | --- |
| team-management | local-only | team.leads.capture, team.demo.request, team.content.read | — |
| infrastructure-os | local-only | infrastructure.projects/procurement/vendors/finance/model.read | workforce.employees.read, inventory.products.read |
| shopping-web | local-only | — (no backend) | — |
| school-management | local-only | school.students/attendance/fees/staff.read | workforce.employees.read, revenue.payments.read |
| luxury-hotel | local-only | hotel.reservations/guests/rooms/dining.read | revenue.invoices.read, inventory.products.read |
| gym-management | local-only | gym.members/memberships/attendance/staff.read | revenue.customers.read, workforce.employees.read |
| restaurant-management | local-only | restaurant.orders/menu/inventory.read, restaurant.pos.operate | inventory.stock.read, revenue.customers.read |
| event-venue-management | local-only | events.bookings/venues/clients/finance/vendors.read | revenue.invoices.read, inventory.products.read |
| inventory-management | **partial** | inventory.products/stock/suppliers/warehouses/purchases.read | revenue.customers.read |
| revenue-crm | local-only | revenue.customers/companies/contacts/deals/invoices/payments.read | inventory.products.read, hotel.guests.read |
| workforce-hrm-pm | local-only | workforce.employees/departments/projects/timesheets.read | — |

`partial` for inventory-management means an in-application `integration_events` table logs
cross-module events locally. It is not an inbound authenticated API.

## 2. Why the graph is centralised

Every consumer needs customers, invoices or products; three products provide the workforce and
inventory primitives. That creates a hub-and-spoke shape around revenue-crm,
inventory-management and workforce-hrm-pm. The registry validation guarantees the graph is
acyclic (`resolveProviders` rejects cycles), so introducing a new edge cannot create a deadlock
of dependencies.

## 3. Delivery sequence

Each step is only marked `live` after an executed request with a real service token.

| Step | Edge | Why first | Prerequisite |
| --- | --- | --- | --- |
| 1 | event-venue → inventory (`inventory.products.read`) | inventory already has the event log and the simplest read model | service-token verifier in inventory; token issuer running |
| 2 | event-venue → revenue (`revenue.invoices.read`) | invoices are already modelled on both sides | revenue-crm OIDC or service principal |
| 3 | gym → workforce (`workforce.employees.read`) | staff lists are duplicated today | workforce service principal |
| 4 | hotel → revenue (`revenue.invoices.read`) | hotel invoicing is the largest duplicate ledger | D1→service auth bridge |
| 5 | school → revenue (`revenue.payments.read`) | fee payments are the highest-value duplicate | RLS review first |
| 6 | infrastructure → inventory (`inventory.products.read`) | procurement already mirrors product data | inventory multi-tenant scoping |

Deliberately not first: anything that writes into another product's database. Integration is
request/response or events through the owner's authenticated API — never a shared table.

## 4. Contract conventions

- Capability ids are `<namespace>.<resource>.<verb>` where verb is `read`, `write`, `operate`.
- A provider publishes events only inside its own namespace (enforced by registry validation).
- Consumers must handle provider absence: a failed integration degrades the feature, never the
  product's core operation.
- Event names are past tense (`hotel.reservation.confirmed`); commands are not events.
- Versioning: additive fields are safe; a breaking contract change requires a new capability id
  and a deprecation window recorded in `registry.json` notes.

## 5. Blockers

| Blocker | Effect |
| --- | --- |
| No running token issuer | no edge can be authenticated |
| Two products without production identity | cannot act as a service principal |
| No outbox table in any product | events are not durable across restarts |
| No executed auth-flow tests | a `live` claim would be unverifiable |
