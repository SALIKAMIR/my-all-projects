# Engineering decisions — Phase 01

Continues `docs/decisions/ARCHITECTURE_DECISIONS.md` (ADR-001 … ADR-014). Each decision records
the context, the choice, the rejected alternatives and the consequence.

---

## ADR-015 — Product metadata lives in per-product manifests

**Context.** The showcase hardcoded eleven products in a JavaScript array, plus the string "11"
in the title, hero, section heading, CTA and footer. Product metadata (category, industries,
lifecycle) existed nowhere machine-readable. Adding a product required editing the page.

**Decision.** Every application owns `essenziat.product.json` at its root. A dependency-free
builder (`platform/products/build.mjs`) discovers, validates and projects them into the internal
registry, a sanitised public catalogue and the showcase data.

**Rejected.** A single central `products.json` hand-edited by humans: it drifts from the
filesystem and lets a product exist without metadata. Runtime fetching from a service: it adds
an operational dependency to a static page and fails when opened from disk.

**Consequence.** One manifest per product is the only authoring surface. A directory without a
manifest fails validation, so products cannot be silently invisible. Publishing stays an
explicit boolean, never a side effect of discovery.

---

## ADR-016 — Generated data is committed and checked for staleness

**Context.** Generated artefacts can either be ignored and rebuilt on demand, or committed and
verified.

**Decision.** Commit `platform/products/registry.json`, `platform/products/public-catalog.json`
and `showcase/products.js`; CI runs `build.mjs --check` and fails when they do not match the
manifests.

**Why.** The showcase works when opened directly from disk (no server, no fetch, no build step),
reviews show real product data in the diff, and staleness is a build failure rather than a
runtime surprise. Deriving the artefacts from manifests keeps a single source of truth.

**Consequence.** A manifest change requires running one command; forgetting it fails CI with the
exact reason.

---

## ADR-017 — The registry builder has no dependencies

**Context.** `tooling` uses `tsx`, `zod` and `typescript`, installed into `tooling/node_modules`.
Discovery is the first step of every pipeline, and it must work on a fresh clone.

**Decision.** Write the registry builder in plain ESM with hand-rolled validation that mirrors
the published JSON Schema. Keep the schema file for editors and future tooling.

**Rejected.** Importing the TypeScript registry validator through `tsx`: discovery would fail
whenever tooling dependencies are absent — exactly the state this phase found the repository in.

**Consequence.** Duplicate rule definitions exist (schema + builder). They are covered by the
same tests and the schema is documentation-first; if they diverge, the builder is authoritative.

---

## ADR-018 — CI produces release records, never deployments

**Context.** A green build is routinely mistaken for a release. `db:*` scripts in products can
migrate or reset a database.

**Decision.** `tooling/ci/pipeline.mjs` runs install/typecheck/build/test per product, records a
release id with commit SHA, per-step outcome and duration, and excludes every `db:*` script.
Nothing in the pipeline deploys or promotes.

**Consequence.** "Deployed" must be evidenced by a separate deployment record that does not yet
exist. The gap is visible in the documentation instead of hidden behind a passing pipeline.

---

## ADR-019 — Nested repositories stay independent and are declared a risk

**Context.** `gym-management` and `school-management` have their own remotes and are gitignored
by the workspace. Both now contain a restructured layout that was never committed to their own
history.

**Decision.** Do not convert them to submodules, do not fold them into the workspace, and do not
commit their pending restructure without the owner's authorisation. Document the exact state and
the recovery command.

**Consequence.** The ecosystem has two products with no current backup. This is recorded as a
high-severity finding (SEC-02) rather than silently fixed, because ownership of those
repositories is not the tooling's to assume.

---

## ADR-020 — Lifecycle is a product state, verification is a separate axis

**Context.** Products carry release-style documents and version numbers, which invites "is it
ready?" to be answered with a single label.

**Decision.** `lifecycle` (in-development → preview → beta → available → maintenance →
discontinued) describes product maturity and is authored in the manifest. Readiness (build,
runtime, security, staging, production) is verified separately in
`APPLICATION-READINESS-MATRIX.md` with evidence.

**Consequence.** A product can be `preview` while not production-ready, and that is legible. No
product is marked `available` in this phase because none has a verified production deployment.
