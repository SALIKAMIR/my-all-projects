# infrastructure/

Cross-application infrastructure that is **not** application source. Everything here
describes or supports the databases, environments and deployment targets of the eleven
applications in `applications/`.

This directory deliberately does not contain copies of application schema or migration
files. Each application owns its own database artefacts under
`applications/<app>/database/`; duplicating them here would create two sources of truth
and let the copies drift. What lives here is the shared layer:

| Path | Contents |
| --- | --- |
| `database/engines/engines.json` | Which engine each application actually runs on, and the compatibility notes that govern any future consolidation. |
| `deployment/targets.json` | Where each application can be deployed (Workers, Node host, static) and what it requires. |
| `environment/README.md` | Where configuration lives and the rules for secrets. |

## Rules

1. **No engine migration without an assessment.** SQLite, D1, PGlite and PostgreSQL all
   remain in use. The registry and `engines.json` record which applications are
   PostgreSQL-compatible, which are not, and why.
2. **No shared database.** Applications never read or write each other's tables. Sharing
   happens over authenticated HTTP contracts described in
   `platform/integration/registry.json`.
3. **Nothing here is generated at build time.** These files are reviewed artefacts, edited
   by hand when an application legitimately changes engine or deployment target.
