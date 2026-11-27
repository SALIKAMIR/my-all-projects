# Architecture decisions

Each decision records the context, the choice, and the consequence — including the parts
that remain unfinished.

---

## ADR-001 — Applications stay separate products

**Context.** Eleven working applications with different runtimes, databases, UI stacks and
release cadences.

**Decision.** Each application keeps its own directory, `package.json`, lockfile, build
configuration and database. The ecosystem shares source and contracts, never a runtime.

**Consequence.** No unified build, no shared deployment, no single `npm install`. Individual
applications can be exported and delivered independently (ADR-006).

---

## ADR-002 — No root workspace orchestration; `file:` dependencies instead

**Context.** A root npm/pnpm workspace would install one `node_modules` for eleven
applications with incompatible React, Tailwind, TypeScript and database driver versions.

**Decision.** No root workspace. Shared packages are referenced with local `file:` paths and
resolved by each application's own package manager.

**Consequence.** Each application installs independently; an export bundle rewrites `file:`
paths to its own layout. Version drift is reported by tooling rather than silently unified.

---

## ADR-003 — Shared packages are source-first TypeScript

**Context.** A build step per shared package would require publishing or pre-building before
every application build, and would need a bundler configuration per consumer.

**Decision.** `main` points at `src/index.ts`; consumers compile the TypeScript directly with
their existing toolchain.

**Consequence.** Shared packages must stay dependency-light and runtime-agnostic (no DOM-only
APIs, no Node-only APIs in browser-facing packages). Type correctness is enforced by
`tooling/tsconfig.shared.json`.

---

## ADR-004 — `shared/ui` ships tokens and foundations, not components

**Context.** Applications use React 18.2/18.3/19.0/19.2/19.3 and Tailwind 3.x/4.x. Shared
components would require one React version and one Tailwind major.

**Decision.** `shared/ui` contains design tokens (TypeScript + CSS custom properties) and an
accessibility/reset foundation. Components remain application-specific.

**Consequence.** Visual consistency is opt-in per application. Any future shared component
library requires a coordinated React/Tailwind upgrade plan, which is out of scope here.

---

## ADR-005 — One database per application, no shared schema

**Context.** PostgreSQL, PGlite, SQLite, D1 and JSON files are all in production use. Several
applications have legitimately overlapping table names (`invoices`, `users`, `organizations`).

**Decision.** Ownership is per database scope (`database.scope` = application id). Tables are
unique within a scope, not globally. No cross-database joins or writes.

**Consequence.** Cross-application reporting requires an integration contract, not SQL.
Migration histories stay independent, so no application is forced through another's schema.

---

## ADR-006 — Project export is a directory, not an archive

**Context.** A single application must be shareable without the other ten, and archives hide
what is inside them.

**Decision.** `tooling/project-export/export.mjs` assembles a directory containing the
application, the transitive closure of shared packages it imports, rewritten `file:`
dependencies, `INSTALL.md` and `EXPORT-MANIFEST.json`. It never includes `node_modules`,
build output, runtime caches, secrets, runtime databases or other applications.

**Consequence.** Anyone can inspect the bundle before zipping it. No ZIP files are produced in
this phase.

---

## ADR-007 — Registry-driven integration, no hardcoded URLs

**Context.** Applications will need each other's data, and hardcoded service URLs across
eleven codebases become unmaintainable and unverifiable.

**Decision.** `platform/integration/registry.json` describes identity, API base path, health
path, capabilities, consumed capabilities and published events. The gateway, service client
and validators all resolve from it. Consumed capabilities must be declared by a provider that
exposes an API, and the graph must be acyclic.

**Consequence.** An integration cannot be claimed without a provider surface. Every entry
currently reports `local-only`/`partial` because no cross-application calls are implemented.

---

## ADR-008 — Development authentication is explicitly separate

**Context.** Several applications had convenience fallbacks (default user, identity header,
fixed password) that could reach production.

**Decision.** Development identity is granted only when (a) the environment is not production
**and** (b) the peer is loopback, or an explicit opt-in flag is set. Production paths fail
closed with `401`.

**Consequence.** Some applications are unusable in production until a real identity provider
is wired (gym, restaurant). That is recorded as an open security issue rather than papered
over with a fallback.

---

## ADR-009 — No shared event broker

**Context.** The deployment targets include Cloudflare Workers (no long-lived processes),
Node hosts and static sites.

**Decision.** The event system is a transactional outbox plus an in-process bus and a relay
that can be driven by any host. No external broker is required or assumed.

**Consequence.** Delivery is at-least-once with idempotency keys; ordering is per aggregate.
A broker can replace the relay later without changing event contracts.

---

## ADR-010 — Tooling validates structure, and reports skips honestly

**Context.** Restructuring eleven applications by moving files is exactly the kind of change
that silently breaks imports and manifests.

**Decision.** Every structural invariant is executable: import resolution, manifest and
workspace integrity, registry validity, environment documentation, shared typecheck. Build
and test runners report `skipped` when dependencies are absent and never count that as a pass.

**Consequence.** `npm run validate` is the gate for any future restructuring. Application
builds are only claimed for the applications actually built in this phase
(currently event-venue-management).

---

## ADR-011 — Oversized files are split only where a real boundary exists

**Context.** Several files exceeded 1,000 lines (`inventory/backend/db.js`,
`shopping/App.jsx`, infrastructure modeler files, CRM/workforce server entry points).

**Decision.** Split when responsibilities are separable without rewriting behaviour.
`inventory/backend/db.js` was split: the 1,084-line DDL moved to
`database/schemas/001_core.sql` behind a loader, leaving a 118-line access module. Files
whose boundaries are not separable without redesigning the feature were left intact and are
listed as known technical debt in the application docs.

**Consequence.** No file was split to satisfy a line-count target, and no functionality was
replaced with placeholders.

---

## ADR-012 — Platform organization context lives in one place

**Context.** `shared/packages/organization` already implements organization context,
membership checks and tenant resolution, while a separate `platform/organization` module was
proposed by the target architecture.

**Decision.** Keep the implementation in `shared/packages/organization` and do not create a
second, competing `platform/organization`. The platform layer consumes organization context
from the verified principal.

**Consequence.** One implementation, one source of truth. The empty `platform/organization`
directory was removed rather than filled with a wrapper.

---

## ADR-013 — Package names are unique per application

**Context.** Moving the applications into one tree revealed identical workspace package names
(`@essenziat/shared`, `@essenziat/web`, `@essenziat/server`, `@essenziat/desktop`) in
gym, school and workforce.

**Decision.** Workspace packages are namespaced by application: `@essenziat/gym-shared`,
`@essenziat/school-web`, `@essenziat/workforce-server`, and so on. All imports, tsconfig
paths and scripts were updated.

**Consequence.** Two applications can be installed side by side or inspected together without
package-name collisions, and an export bundle is unambiguous.

---

## ADR-014 — Git is the only local ↔ page transport

**Context.** The request was a permanent, automatic connection between the local folder and the
uploaded project entries on the page, without repeated ZIP uploads. The platform was inspected
rather than assumed: Freebuff Desktop already reads and writes the real folder, while a Cloud
project is a per-chat copy with no local-folder link, no watcher, no write-back and no public
API for pushing files into an existing project entry. Uploads are archives.

**Decision.** Keep the Desktop binding as the development connection (no uploads at all) and
use the project's git remote as the transport to the page side, with `tooling/sync/agent.mjs`
as the lightweight local agent that journals, commits, pushes and pulls. Do not build a fake
upload channel, a mirror daemon, or a second copy of the tree.

**Consequence.** Changes reach the page by push plus pull, not by an always-on channel into a
Cloud snapshot. The local folder stays authoritative, history is recoverable, conflicts are
detected instead of overwritten, and the limitation is documented rather than hidden. Should
the platform ever expose a linked-folder API, only the agent's transport layer changes;
`sync/projects.json` already describes the identity mapping it would need.
