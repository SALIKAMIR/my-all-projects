# ESSENZIAT DIGITAL — Integration Audit

*Based on product manifests, generated integration registries, and source inspection. All cross-product integration is currently declared, not implemented.*

---

## 1. Integration status across the portfolio

Every product’s generated `docs/README.md` reports an integration status:

- **local-only** is reported by most products.
- **partial** is reported by Inventory Management.

That means: **integration contracts exist, but implemented cross-application data flow does not.**

---

## 2. Declared capabilities by product

### Team Management

- Served: `team.leads.capture`, `team.demo.request`, `team.content.read`
- Consumed: none
- Published events: `team.lead.captured`
- Reality: no persistence, so these are stubs only.

### Infrastructure OS

- Local-first; no inbound cross-app API flow.
- Strong internal module integration, weak external integration by design.

### Shopping Web

- Served: `shopping.catalog.browse`, `shopping.showroom.browse`
- Consumed: none
- Reality: no backend, so these are presentation contracts.

### School Management

- Served: `school.students.read`, `school.attendance.read`, `school.fees.read`, `school.staff.read`
- Consumed: `workforce.employees.read`, `revenue.payments.read`
- Published: `school.fee.paid`, `school.student.enrolled`
- Reality: contracts exist; cross-app calls not implemented.

### Luxury Hotel

- Served: `hotel.reservations.read`, `hotel.guests.read`, `hotel.rooms.read`, `hotel.dining.read`
- Consumed: `revenue.invoices.read`, `inventory.products.read`
- Published: `hotel.reservation.confirmed`

### Gym Management

- Served: `gym.members.read`, `gym.memberships.read`, `gym.attendance.read`, `gym.staff.read`
- Consumed: `revenue.customers.read`, `workforce.employees.read`
- Published: `gym.member.enrolled`, `gym.invoice.issued`

### Restaurant Management

- Served: `restaurant.orders.read`, `restaurant.menu.read`, `restaurant.inventory.read`, `restaurant.pos.operate`
- Consumed: `inventory.stock.read`, `revenue.customers.read`
- Published: `restaurant.order.closed`

### Event & Venue Management

- Served: broad event/venue/booking/finance contracts
- Consumed: none declared prominently
- Published: broad event/booking events

### Inventory Management

- Served: `inventory.products.read`, `inventory.stock.read`, `inventory.suppliers.read`, `inventory.warehouses.read`, `inventory.purchases.read`
- Consumed: `revenue.customers.read`
- Published: `inventory.stock.depleted`, `inventory.purchase_order.created`

### Revenue CRM

- Served: `revenue.customers.read`, `revenue.companies.read`, `revenue.contacts.read`, `revenue.deals.read`, `revenue.invoices.read`
- Consumed: `inventory.products.read`, `hotel.guests.read`
- Published: `revenue.invoice.issued`, `revenue.deal.won`

### Workforce HRM+PM

- Served: `workforce.employees.read`, `workforce.departments.read`, `workforce.projects.read`, `workforce.timesheets.read`
- Consumed: none declared prominently
- Published: `workforce.employee.created`, `workforce.payroll.processed`

---

## 3. Most valuable candidate integrations

These are candidates, not assumptions that all must be built.

### Restaurant + Inventory

- **Benefit:** POS orders and purchasing can reflect stock movements; inventory can inform availability and purchasing.
- **Requirement:** shared stock movement contract, ownership boundaries, real-time or reconciled sync.
- **Ownership:** Restaurant operates day-to-day stock movements; Inventory can be the system of record for broader stock/catalogue if desired. Decide which owns what before building.

### Shopping Web + Inventory (or a commerce backend)

- **Benefit:** real catalogue, cart, orders, inventory.
- **Requirement:** a backend with products/variants, cart, orders, payments. Shopping Web currently has none.
- **Ownership:** likely a new or existing commerce backend; Inventory could share catalogue, but Shopping Web needs order/payment ownership too.

### Revenue CRM + other business products

- **Benefit:** CRM can reference customers/companies across products; invoices can link to external revenue events.
- **Requirement:** customer/company identity mapping, tenant isolation, read contracts.
- **Ownership:** CRM should own customer/company/deal records; other products may reference them.

### Workforce HRM + Team Management

- **Benefit:** org chart and people data could be shared where applicable.
- **Requirement:** identity/employment record contract.
- **Ownership:** Workforce owns employment records; Team Management currently has no persistence.

### Event & Venue + CRM

- **Benefit:** clients/contacts can be shared; leads can become clients.
- **Requirement:** client/contact contract and ownership rules.

### Luxury Hotel + Restaurant (if both are hospitality offerings)

- **Benefit:** shared guest experiences, dining, services.
- **Requirement:** guest identity and service contracts.
- **Ownership:** Hotel owns guest/reservation; dining/services may be shared or separate.

---

## 4. Integration constraints

1. **Different runtimes:** Workers vs Node servers vs static sites. Cross-product calls must go through HTTP APIs, not in-process calls.
2. **Different databases:** do not merge databases just to make integration easier. Use APIs/events.
3. **Different auth models:** integration must be secured per product, preferably with the consuming product authenticating to the serving product’s API under its own controls.
4. **Tenant isolation:** any cross-product read of another product’s data must preserve tenant boundaries.
5. **Data ownership:** each integration should explicitly decide which system owns each record.

---

## 5. Recommended integration architecture principle

- Build integrations as **APIs first**, with explicit contracts, owned by the product that owns the data.
- Add **events** only where reactive cross-product behavior is needed, and keep events ephemereal/auxiliary, with authoritative data in the owning product.
- Start with **read contracts** before write contracts; read is lower risk and higher value early.
- Do not create a central shared database to sidestep integration difficulty.

---

## 6. Immediate integration reality check

- No cross-product integration is verified as working today.
- Team Management and Shopping Web cannot be meaningful integration sources until they have persistence/backend.
- Revenue CRM and Event & Venue are the strongest potential integration hubs once their auth/runtime are verified.
- Inventory is the strongest candidate catalogue/stock read source for other products.

---

## 7. Priority view

1. **Commerce backend** (Shopping Web real catalogue/orders/payments) is the biggest single integration/blocker for Shopping Web.
2. **Restaurant + Inventory stock contract** is the most natural operational integration if both become operational.
3. **CRM as a customer/company hub** is valuable once it is verified running.
4. Other integrations are valuable but lower priority until each participating product is coherent on its own.
