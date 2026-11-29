# ESSENZIAT DIGITAL — Dependency and Execution Sequence

*Derived from the existing audit set. This document encodes ordering rules, parallelization rules, gate decisions, and a sequence for executing implementation work. It does not modify application source and does not begin implementation.*

---

## 1. Reading this document

This is the execution sequencing layer for the implementation batch plan. The batch plan says *what* the batches are; this document says *in what order they may be attempted*, *what blocks what*, and *what may safely run in parallel*.

Two rules govern the sequence:

1. **Do not attempt work before its gates are resolved.**
2. **Do not parallelize work that shares a database, a platform credential, or a deployment target unless the environments are isolated.**

---

## 2. Global gate decisions

These are product-direction decisions that must be made before the corresponding large work is started. They are not implementation tasks; they are decisions that shape implementation.

### 2.1 Shopping Web commerce goal

- **Gate for:** `COM-S-01`, `COM-S-02`, `INT-04`.
- **Decision:** Is Shopping Web a storefront prototype, or is it a real commerce store?
- **If prototype:** no commerce backend is needed; polish work only.
- **If commerce:** the commerce backend is a large build and is the biggest single blank spot for that goal.
- **Recommended action:** decide this before any Shopping Web implementation beyond polish.

### 2.2 Team Management goal

- **Gate for:** `TE-01` and any employee-app work.
- **Decision:** Is Team Management a marketing/lead-capture portal, or an employee app?
- **If portal:** the gap is a small database + persistence layer for a defined scope.
- **If employee app:** the current marketing site is not the product; this is a large new build.
- **Recommended action:** decide this before building Team Management persistence or any employee-app features.

### 2.3 Infrastructure OS target

- **Gate for:** `IW-01`.
- **Decision:** Is Infrastructure OS meant to stay local-first single-user, or become a multi-user SaaS?
- **If local-first:** the product is already strong; the remaining work is CAD/3D/AI enhancements and operational hardening.
- **If SaaS:** a real auth/access model, multi-user isolation, and deployment hardening are required.
- **Recommended action:** decide this before building any SaaS path for Infrastructure OS.

### 2.4 First integrations

- **Gate for:** `INT-02`, `INT-03`, and other integration work.
- **Decision:** Which integrations, if any, should be built first?
- **Recommended action:** select integrations only after the participating products are coherent on their own.

---

## 3. Dependency graph

### 3.1 Critical path dependencies

```
Gate decisions
  │
  ├── Shopping Web commerce goal ──► COM-S-01 ──► COM-S-02, INT-04
  ├── Team Management goal ──► TE-01 (if portal) / employee-app build (if app)
  └── Infrastructure OS target ──► IW-01 (if SaaS)

Gym production auth (AUTH-G-01) ──► Gym module runtime verification (GM-01)
Restaurant production auth (AUTH-R-01) ──► Restaurant runtime verification (RC-01)

INT-01 (integration selection) ──► INT-02, INT-03, and other selected integrations
INT-02 ──► Restaurant + Inventory readiness
INT-03 ──► Revenue CRM readiness

QA-01 / QA-02 (verification program) ──► completion claims for any product
```

### 3.2 What each critical dependency means

- **AUTH-G-01 before GM-01:** Gym module verification should not be trusted until production auth is fixed, because authenticated module workflows depend on a working auth path.
- **AUTH-R-01 before RC-01:** same reasoning for Restaurant.
- **COM-S-01 before COM-S-02 and INT-04:** Shopping Web real catalogue/orders/payments and storefront integration depend on the commerce backend.
- **INT-01 before integration work:** integrations should be selected and ownership defined before any integration is built.
- **QA-01/QA-02 before completion claims:** no product should be declared complete without runtime verification and vulnerability scans where applicable.

### 3.3 No dependency violations to plan around

The audit did not find a situation where two independent large projects must be serialized because they share a database or credential. The products are mostly independent. The main serialization is:
- auth before module/runtime verification for Gym and Restaurant;
- commerce backend before Shopping Web commerce integration;
- product readiness before integrations.

---

## 4. Order of execution

### 4.1 Phase 0 — Resolve gate decisions

- Decide Shopping Web commerce goal.
- Decide Team Management goal.
- Decide Infrastructure OS target.
- Decide which integrations, if any, to build first.

These decisions should be documented with rationale. They are small in effort but large in consequence.

### 4.2 Phase 1 — Critical foundational work

1. **Gym production auth verifier (`AUTH-G-01`)**
2. **Restaurant production auth verifier (`AUTH-R-01`)**

These two are independent and can be worked in parallel if the environments are isolated. They are the first implementation work for the critical auth gaps.

### 4.3 Phase 2 — Verification-first for the strongest products

Once environments are ready, verify the products with the strongest source foundations:

1. **Event & Venue runtime verification (`EV-01`)**
2. **Revenue CRM runtime verification (`RV-01`)**
3. **Infrastructure OS operational verification for its current local-first purpose** (not SaaS unless that is the target)

Then, as environment allows:

4. **School runtime and tenant scoping verification (`SC-01`, `AUTH-S-01`)**
5. **Restaurant runtime verification (`RC-01`)** after auth is fixed
6. **Inventory runtime verification (`IN-01`)** and login UX (`AUTH-I-01`)
7. **Workforce runtime verification (`WF-01`)**
8. **Gym module runtime verification (`GM-01`)** after auth is fixed
9. **Luxury Hotel admin PMS and auth verification (`HW-01`, `AUTH-L-01`)**

This phase is verification-heavy. It is not a single batch; it is a sequence of product-by-product verification prompts, parallelized where products are independent and environments are ready.

### 4.4 Phase 3 — Complete the big blank spot if pursued

- **Shopping Web commerce backend (`COM-S-01`)**, only if commerce is the goal.
- This is a large build and should be split into ordered stages: backend/core, orders, payments, admin, storefront integration.

### 4.5 Phase 4 — Select and build integrations

- First, `INT-01` (integration contracts review and selection).
- Then selected integrations, only after the participating products are coherent.

### 4.6 Phase 5 — Polish, documentation, and long-tail enhancements

- Targeted UI/design work after the product works.
- Documentation normalization for weaker products.
- Long-tail items: Infrastructure OS CAD/3D completion, advanced AI streaming/tooling.

---

## 5. Parallelization rules

### 5.1 What can be parallelized

- Dependency scans and runtime verification for different products can be parallelized once their environments are ready.
- Gym auth and Restaurant auth are independent and can be parallelized if environments are isolated.
- Documentation cleanup for different products can be parallelized.
- Runtime verification of School, Event & Venue, Inventory, Workforce, Revenue CRM, and Restaurant can be parallelized once their environments are ready.

### 5.2 What must not be parallelized

- Work that shares a database, a platform credential, or a deployment target, unless the environments are isolated.
- Auth and module/runtime verification for the same product in a way that assumes the auth is already done.
- Commerce backend and storefront integration in a way that assumes the backend is already complete.

### 5.3 Practical parallelization guidance

- If you have agents or prompts running in parallel, assign each to a different product or a different independent task.
- Do not run two prompts against the same product's database at the same time.
- Do not run Cloudflare Worker product setup in parallel with another product that shares the same platform credentials or target unless they are isolated.

---

## 6. Blocked work and when it becomes unblocked

| Blocked work | Blocked by | Becomes unblocked when |
|---|---|---|
| Shopping Web real catalogue/orders/payments (`COM-S-02`, `INT-04`) | `COM-S-01` and the commerce goal decision | Commerce goal decided and commerce backend built |
| Restaurant + Inventory stock contract (`INT-02`) | `INT-01` and Restaurant/Inventory readiness | Integration selected and both products coherent |
| CRM as customer/company hub (`INT-03`) | `INT-01` and Revenue CRM readiness | Integration selected and Revenue CRM coherent |
| Infrastructure OS SaaS path (`IW-01`) | Infrastructure OS target decision | SaaS target chosen |
| Team Management persistence (`TE-01`) | Team Management goal decision | Goal decided |
| Integration work in general | Participating product readiness | Each participating product is coherent on its own |

---

## 7. Execution sequence at a glance

1. Resolve gate decisions.
2. Gym and Restaurant production auth (parallel if isolated).
3. Verify the strongest products: Event & Venue, Revenue CRM, Infrastructure OS local-first.
4. Verify the large backends as environment allows: School, Restaurant (after auth), Inventory, Workforce, Gym (after auth), Luxury Hotel.
5. If commerce is the goal, build Shopping Web commerce backend in stages.
6. Select integrations, then build selected integrations after participating products are ready.
7. Polish, document, and handle long-tail enhancements last.

---

## 8. Consistency checks before starting any batch

Before starting any implementation batch, confirm:

- The batch's gates are resolved.
- The batch does not assume unverified functionality works.
- The batch does not share a database, credential, or deployment target with another concurrent batch unless environments are isolated.
- The batch has measurable acceptance criteria.
- The batch preserves existing data and Git history.
- The batch does not change production configuration without authorization.

---

## 9. What this sequence does not allow

- It does not allow starting Shopping Web commerce before the commerce goal is decided.
- It does not allow building integrations before the participating products are coherent.
- It does not allow declaring a product complete before it has been verified running.
- It does not allow parallelizing work that shares a database, credential, or deployment target without isolation.
- It does not allow skipping the auth-before-module-verification ordering for Gym and Restaurant.

---

## 10. Acceptance criteria for this document

This document is sufficient when:

- It encodes the dependency graph for the major implementation tasks.
- It specifies which work may be parallelized and which may not.
- It identifies the gate decisions that shape large work.
- It provides a workable execution sequence that matches the audit's findings.
- It does not modify application source and does not begin implementation.

---

*End of dependency and execution sequence document.*
