# ESSENZIAT DIGITAL — Master Development Roadmap

*Prioritized implementation order based on completion level, defect severity, business importance, security risk, dependencies, and complexity. This is a roadmap, not a commitment to build everything in this phase.*

---

## Group A — Foundational and critical work

These unblock other work or address major security/useability risks.

1. **Gym production auth verifier** (`AUTH-G-01`)
   - Reason: Gym has a real backend but production fails closed. This is both a security and usability blocker for commercial use.
2. **Restaurant production auth verifier** (`AUTH-R-01`)
   - Reason: same class of blocker as Gym for a product with a broad operational surface.
3. **Cross-product dependency scans and runtime verification plan** (`QA-01`, `QA-02`)
   - Reason: many products are not verified running in this audit. Verification should precede completion claims.

---

## Group B — Quick completion opportunities

These are already close to a usable state for a defined scope and can be improved through a small number of focused prompts.

1. **Team Management persistence** (`TE-01`) only if the product goal is a lead/demo/integration capture portal with a database.
   - Reason: the marketing site is already strong; the gap is a small database + persistence layer if that is the product.
2. **Workforce demo credential cleanup** (`AUTH-W-01`)
   - Reason: small, simple, and removes a production guidance problem.
3. **Documentation normalization** (`DOC-01`) for weaker products.
   - Reason: improves maintainability with limited scope.

---

## Group C — Medium development projects

These need meaningful feature development and/or verification, but not a full architecture rebuild.

1. **Revenue CRM runtime verification** (`RV-01`)
   - Reason: strong foundation; completion is mostly verify-and-fill, not rebuild.
2. **Event & Venue runtime verification** (`EV-01`)
   - Reason: strong source foundation; verify and complete modules.
3. **Luxury Hotel admin PMS completion verification** (`HW-01`) and admin/auth verification (`AUTH-L-01`)
   - Reason: strong guest UX; admin and backend need verification.
4. **Inventory login UX** (`AUTH-I-01`) and runtime verification (`IN-01`)
   - Reason: real backend exists; the blocker is login UX and verification.
5. **Workforce runtime verification** (`WF-01`)
   - Reason: broad backend; verify and decide PostgreSQL-vs-JSON path.
6. **School runtime and tenant scoping verification** (`SC-01`, `AUTH-S-01`)
   - Reason: large backend; verify and harden.

---

## Group D — Major engineering projects

These need substantial backend/database/core functionality work.

1. **Shopping Web commerce backend** (`COM-S-01`)
   - Reason: the product currently has no backend, no orders, no payments. If commerce is the goal, this is a large build.
2. **Gym module runtime verification** (`GM-01`)
   - Reason: after auth is fixed, the broad module surface needs runtime verification and completion.
3. **Restaurant runtime verification** (`RC-01`)
   - Reason: broad v1 router needs runtime verification and likely module completion.
4. **Infrastructure OS SaaS path** (`IW-01`) only if multi-user SaaS is the target.
   - Reason: otherwise the product is already strong for local-first use.

---

## Group E — Long-term development

These are long-cycle items.

1. **Infrastructure OS CAD/3D completion** (`DES-I-01`)
   - Reason: professional modelling environment work; arcs/groups/rotate, opening subtraction, IFC/DWG, and other modelling workflows are long-term.
2. **Selected cross-product integrations** (`INT-01` through `INT-04` as chosen)
   - Reason: valuable, but should come after each participating product is coherent on its own.
3. **Advanced AI streaming/tooling** across products
   - Reason: enhancement work, not core completion for most products.

---

## Why this order

- **Auth first for Gym and Restaurant** because they have real backends and the biggest production-auth gap.
- **Verification-heavy middle** because several large products were not run in this audit; run them before declaring completion.
- **Shopping Web commerce** is a large blank spot if commerce is the goal, so it is grouped separately and not downgraded just because the UI looks polished.
- **Integrations last** because cross-product value depends on the participating products being coherent first.
- **Long-tail modelling and AI** stay long-term because they are enhancements, not core operational completion for most products.

---

## Suggested milestones

- **Milestone 1:** critical auth gaps identified and scheduled; verification plan for the strongest products.
- **Milestone 2:** Gym and Restaurant production auth done; targeted products verified running.
- **Milestone 3:** Shopping Web commerce decision and backend build, if pursued.
- **Milestone 4:** selected integrations built only after participating products are ready.
- **Milestone 5:** polish, documentation, and long-tail enhancements.

---

## What this roadmap does not say

- It does not say all 11 products must be finished before any one is useful.
- It does not say every product needs the same amount of work.
- It does not say integrations are mandatory; they are candidates.
- It does not say Infrastructure OS must become a multi-user SaaS unless that is the chosen target.
