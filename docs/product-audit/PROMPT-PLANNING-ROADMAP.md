# ESSENZIAT DIGITAL — Prompt Planning Roadmap

*Planning estimates only. Not execution instructions and not effort guarantees.*

---

## Guiding principle

Do not split work into one prompt per tiny visual fix when a coherent batch is safer, and do not combine unrelated large architectural changes into one prompt. Match prompt boundaries to implementation boundaries.

---

## One-prompt work (SMALL)

These can usually be done in one focused prompt if they have no conflicting dependencies:

- Workforce demo credential cleanup (`AUTH-W-01`)
- Documentation normalization for a single weaker product (`DOC-01` per product)
- Targeted storefront polish for Shopping Web (`DES-SH-01`)
- Small UI consistency fixes for a product whose runtime is already verified
- Add a small workflow into an existing working module with existing backend/database

Group small visual/text fixes for the same product together when they touch the same screen or component.

---

## Multi-prompt work (MEDIUM/LARGE)

These typically need more than one prompt:

- Gym production auth verifier (`AUTH-G-01`)
- Restaurant production auth verifier (`AUTH-R-01`)
- School production auth hardening + tenant scoping verification (`AUTH-S-01`)
- Inventory login UX (`AUTH-I-01`)
- Luxury Hotel admin/auth verification (`AUTH-L-01`)
- Revenue CRM runtime verification (`RV-01`)
- Event & Venue runtime verification (`EV-01`)
- School runtime + tenant scoping verification (`SC-01`)
- Restaurant runtime verification (`RC-01`)
- Inventory runtime verification (`IN-01`)
- Workforce runtime verification (`WF-01`)
- Gym module runtime verification (`GM-01`)
- Team Management persistence (`TE-01`)
- Hotel admin PMS completion verification (`HW-01`)
- Shopping Web commerce backend (`COM-S-01`)
- Integration contracts review and selection (`INT-01`)
- Per-product dependency scans and runtime checks (`QA-01`, `QA-02`)

Good prompt boundaries for multi-prompt work:

- **Auth work:** backend identity model → middleware → route protection → config → tests.
- **Runtime verification:** install → database → dev boot → key workflow checks → build/typecheck.
- **Commerce backend:** core data model + APIs → cart/orders → payments → admin → integration to storefront.

---

## BLOCKED work

These depend on another foundational task first:

- Shopping Web real catalogue/orders/payments (`COM-S-02`, `INT-04`) depend on `COM-S-01`.
- Restaurant + Inventory stock contract (`INT-02`) depends on `INT-01` and on Restaurant/Inventory readiness.
- CRM as customer/company hub (`INT-03`) depends on `INT-01` and on Revenue CRM readiness.
- Integration work in general should wait until each participating product is coherent on its own.

---

## FUTURE / postponed

- Infrastructure OS CAD/3D completion (`DES-I-01`) is a long-tail modelling roadmap item.
- Advanced AI streaming/tool execution across products is a future enhancement until core products are complete.
- Non-core integrations should stay FUTURE until the core products are verified.

---

## Parallel work opportunities

These can be parallelized safely because they are independent products:

- Dependency scans and runtime verification for different products can run in parallel across prompts/agents.
- Auth hardening for Gym and Restaurant are independent of each other.
- Runtime verification of School, Event & Venue, Inventory, Workforce, Revenue CRM, and Restaurant can be parallelized once their environments are ready.
- Documentation cleanup for different products can be parallelized.

Do not parallelize work that shares a database, a platform credential, or a deployment target unless the environments are isolated.

---

## Suggested implementation sequence

1. **Stabilize and verify first.**
   - Pick the products with the strongest source posture and verify them running: Event & Venue, Revenue CRM, Infrastructure OS modules, then School/Restaurant/Workforce/Inventory/Gym as environment allows.
2. **Fix critical auth gaps second.**
   - Gym and Restaurant production auth before any commercial use of those products.
3. **Complete the biggest blank spot third.**
   - Shopping Web commerce backend if commerce is the goal.
4. **Build selected integrations fourth.**
   - Only after the participating products are coherent.
5. **Polish and document last.**
   - Targeted UI/design work and documentation normalization after the product works.

---

## What not to plan as one prompt

- Building Shopping Web commerce, Restaurant runtime, School runtime, and Gym auth all in one prompt.
- Rewriting all 11 products to one design system in one prompt.
- Merging all databases into one database in one prompt.

---

## Final planning note

The right next prompt is the one that verifies or completes a single product or a single foundational capability, not a prompt that tries to finish the whole portfolio.
