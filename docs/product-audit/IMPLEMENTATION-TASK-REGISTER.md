# ESSENZIAT DIGITAL — Implementation Task Register

*Task IDs are prefixed by product. Priority: P0 critical, P1 high, P2 medium, P3 low/future. Classifications: SMALL, MEDIUM, LARGE, CRITICAL/FOUNDATIONAL.*

---

## AUTH-G-01 — Gym production auth verifier

- **Module:** auth
- **Current condition:** dev identity-header bypass; production fails closed
- **Required change:** wire a real session/token verifier for production
- **Category:** CRITICAL/FOUNDATIONAL
- **Priority:** P0
- **Dependencies:** auth architecture decision, session/token model, deployment config
- **Prompt grouping:** MULTI-PROMPT (backend auth + middleware + routes + config + tests)

## AUTH-R-01 — Restaurant production auth verifier

- **Module:** auth
- **Current condition:** production auth incomplete
- **Required change:** complete production identity provider/verifier
- **Category:** CRITICAL/FOUNDATIONAL
- **Priority:** P0
- **Dependencies:** auth architecture decision, session model, deployment config
- **Prompt grouping:** MULTI-PROMPT

## AUTH-S-01 — School production auth hardening

- **Module:** auth
- **Current condition:** session-cookie model present; dev bypass must be off in production; tenant scoping not fully verified
- **Required change:** verify production paths disable dev bypass; audit tenant scoping per route
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** runtime verification
- **Prompt grouping:** MULTI-PROMPT

## AUTH-I-01 — Inventory login UX

- **Module:** auth + frontend
- **Current condition:** no login screen; API rejects unauthenticated requests
- **Required change:** add login screen and session creation UX
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** session model, frontend auth flow
- **Prompt grouping:** MULTI-PROMPT

## AUTH-L-01 — Luxury Hotel production admin/auth verification

- **Module:** auth
- **Current condition:** admin auth model present; runtime completeness unverified
- **Required change:** verify staff auth and guest session integrity at runtime
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** D1 runtime, admin PMS verification
- **Prompt grouping:** MULTI-PROMPT

## AUTH-W-01 — Workforce demo credential cleanup

- **Module:** auth
- **Current condition:** demo credentials in README
- **Required change:** remove/replace demo credentials for production guidance
- **Category:** SMALL
- **Priority:** P1
- **Dependencies:** none
- **Prompt grouping:** ONE PROMPT

---

## COM-S-01 — Shopping Web commerce backend

- **Module:** backend + database + orders + payments
- **Current condition:** no backend, no persistence, no payments
- **Required change:** build backend with products/variants, cart, checkout, payments, orders, admin
- **Category:** LARGE
- **Priority:** P0 if commerce is the goal
- **Dependencies:** payment provider decision, database choice, admin design
- **Prompt grouping:** MULTI-PROMPT, split by backend/core, orders, payments, admin

## COM-S-02 — Shopping Web real catalogue/product data

- **Module:** backend + frontend
- **Current condition:** generated demo catalogue only
- **Required change:** connect storefront to real product data
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** COM-S-01
- **Prompt grouping:** MULTI-PROMPT, part of commerce backend scope

---

## RV-01 — Revenue CRM runtime verification

- **Module:** full product
- **Current condition:** source strong; runtime/workflow verification not done here
- **Required change:** run dev/build/test/e2e
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** platform setup, Freebuff auth config
- **Prompt grouping:** MULTI-PROMPT

## EV-01 — Event & Venue runtime verification

- **Module:** full product
- **Current condition:** strong source; runtime not verified here
- **Required change:** run install/build/DB/API tests/e2e
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** PostgreSQL, Prisma client generation
- **Prompt grouping:** MULTI-PROMPT

## IW-01 — Infrastructure OS operational verification for SaaS path

- **Module:** auth + deployment
- **Current condition:** local-first, login-free
- **Required change:** decide whether SaaS multi-user is a target; if yes, add auth/access model
- **Category:** LARGE
- **Priority:** P1 if SaaS is the target
- **Dependencies:** product direction decision
- **Prompt grouping:** MULTI-PROMPT

## SC-01 — School runtime and tenant scoping verification

- **Module:** full product
- **Current condition:** large backend; runtime/RLS consistency not verified here
- **Required change:** run install/build/DB/tests; verify tenant scoping
- **Category:** LARGE
- **Priority:** P1
- **Dependencies:** PostgreSQL/PGlite, migrations, seed
- **Prompt grouping:** MULTI-PROMPT

## RC-01 — Restaurant runtime verification

- **Module:** full product
- **Current condition:** broad v1 router; runtime not verified here
- **Required change:** run install/DB start/migrate/dev/test
- **Category:** LARGE
- **Priority:** P1
- **Dependencies:** pnpm install, PostgreSQL, auth decision
- **Prompt grouping:** MULTI-PROMPT

## IN-01 — Inventory runtime verification

- **Module:** full product
- **Current condition:** real backend; runtime not verified here
- **Required change:** run install/dev/build/API tests
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** SQLite, session setup
- **Prompt grouping:** MULTI-PROMPT

## WF-01 — Workforce runtime verification

- **Module:** full product
- **Current condition:** broad backend; runtime not verified here
- **Required change:** run install/build/test; verify PostgreSQL vs JSON fallback usage
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** PostgreSQL or JSON store decision
- **Prompt grouping:** MULTI-PROMPT

---

## GM-01 — Gym module runtime verification

- **Module:** modules
- **Current condition:** broad backend; runtime not verified here
- **Required change:** run dev/DB/migrate/seed/web build; verify key modules
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** auth decision, PostgreSQL/PGlite
- **Prompt grouping:** MULTI-PROMPT

## TE-01 — Team Management persistence

- **Module:** backend + database
- **Current condition:** no persistence
- **Required change:** add database/ persistence for leads/demo/integration requests if that is the product goal
- **Category:** MEDIUM
- **Priority:** P1 if portal+data is the goal
- **Dependencies:** product direction decision
- **Prompt grouping:** MULTI-PROMPT

## HW-01 — Hotel admin PMS completion verification

- **Module:** admin
- **Current condition:** admin route tree present; completeness unverified
- **Required change:** verify admin PMS workflows end to end
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** D1 runtime, admin UX verification
- **Prompt grouping:** MULTI-PROMPT

---

## DES-SH-01 — Shopping Web storefront polish

- **Module:** frontend
- **Current condition:** polished prototype
- **Required change:** targeted UI improvements only if needed
- **Category:** SMALL
- **Priority:** P2
- **Dependencies:** none
- **Prompt grouping:** ONE PROMPT

## DES-I-01 — Infrastructure OS CAD/3D completion

- **Module:** design/studio
- **Current condition:** partial CAD/3D
- **Required change:** add arcs/groups/rotate, opening subtraction, IFC/DWG if required
- **Category:** LARGE
- **Priority:** P2/FUTURE
- **Dependencies:** modelling roadmap
- **Prompt grouping:** MULTI-PROMPT

## DES-G-01 — Gym UI/UX verification

- **Module:** frontend
- **Current condition:** not visually inspected here
- **Required change:** verify consistency and usability once runtime is available
- **Category:** SMALL/MEDIUM
- **Priority:** P2
- **Dependencies:** runtime verification
- **Prompt grouping:** ONE-MULTI PROMPT

## DES-R-01 — Restaurant POS/kitchen operability UX

- **Module:** frontend
- **Current condition:** not visually inspected here
- **Required change:** verify POS/kitchen UX under operational timing assumptions
- **Category:** MEDIUM
- **Priority:** P2
- **Dependencies:** runtime verification
- **Prompt grouping:** MULTI-PROMPT

## DES-V-01 — Event & Venue booking/finance UX verification

- **Module:** frontend
- **Current condition:** not visually inspected here
- **Required change:** verify booking/invoice UX at runtime
- **Category:** SMALL/MEDIUM
- **Priority:** P2
- **Dependencies:** runtime verification
- **Prompt grouping:** ONE-MULTI PROMPT

---

## INT-01 — Integration contracts review and selection

- **Module:** cross-product
- **Current condition:** declared only
- **Required change:** select which integrations to build and define ownership
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** product direction, participating product readiness
- **Prompt grouping:** ONE PROMPT (planning), then MULTI-PROMPT per integration

## INT-02 — Restaurant + Inventory stock contract

- **Module:** integration
- **Current condition:** declared only
- **Required change:** define stock read/write contract and ownership
- **Category:** MEDIUM
- **Priority:** P2
- **Dependencies:** INT-01, Restaurant and Inventory readiness
- **Prompt grouping:** MULTI-PROMPT

## INT-03 — CRM as customer/company hub

- **Module:** integration
- **Current condition:** declared only
- **Required change:** define customer/company identity mapping and read contracts
- **Category:** MEDIUM
- **Priority:** P2
- **Dependencies:** INT-01, Revenue CRM readiness
- **Prompt grouping:** MULTI-PROMPT

## INT-04 — Shopping Web + commerce backend integration

- **Module:** integration
- **Current condition:** none
- **Required change:** connect storefront to backend orders/catalogue/payments
- **Category:** LARGE
- **Priority:** P0 if commerce is the goal
- **Dependencies:** COM-S-01
- **Prompt grouping:** MULTI-PROMPT, part of commerce work

---

## QA-01 — Dependency vulnerability scans

- **Module:** cross-product
- **Current condition:** not executed in this audit
- **Required change:** run dependency vulnerability checks per product
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** install/runtime access
- **Prompt grouping:** MULTI-PROMPT, can be parallelized per product

## QA-02 — Per-product build/typecheck/runtime checks before completion claims

- **Module:** cross-product
- **Current condition:** many products not run in this audit
- **Required change:** verify each product before declaring completion
- **Category:** MEDIUM
- **Priority:** P1
- **Dependencies:** installs, databases, platform setup
- **Prompt grouping:** MULTI-PROMPT

## DOC-01 — Project documentation normalization

- **Module:** documentation
- **Current condition:** uneven documentation quality
- **Required change:** add/update README/architecture docs for weaker products
- **Category:** SMALL
- **Priority:** P2
- **Dependencies:** none
- **Prompt grouping:** ONE PROMPT per product or grouped small batch

---

## Task dependency summary

- AUTH-G-01 and AUTH-R-01 are the first critical items for Gym and Restaurant if they are to be production-ready.
- COM-S-01 is the foundational item for Shopping Web commerce.
- RV-01, EV-01, SC-01, RC-01, IN-01, WF-01 are verification-first items; they should be run before declaring those products complete.
- QW-01 and QA-02 are cross-cutting.
- Integration tasks depend on INT-01 and on participating product readiness.
