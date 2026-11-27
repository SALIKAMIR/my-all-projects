# CI/CD architecture

## 1. Separation that must not be broken

```
source change ──▶ validation ──▶ build ──▶ release record
                                              │
                                              └─(explicit, authorised)─▶ deployment
```

A Git push, a green CI run or a written release record is **never** evidence of a deployment.
Nothing in this repository deploys, promotes or publishes an environment today.

## 2. Implemented now

### Ecosystem validation — `tooling/validation/validate-all.mjs`

Six sequential steps, each a separate process so one failure cannot hide another:

| Step | Checks |
| --- | --- |
| imports | every relative/alias import resolves; shared/platform imports are legal |
| manifests | workspace package.json integrity, lockfile presence, script sanity |
| registry | integration registry schema, table ownership, capability namespaces, acyclic graph |
| products | product manifests valid and generated artefacts current (`--check`) |
| environment | no committed env files; variables used vs documented per product |
| typecheck:shared | `tsc --noEmit` over shared packages and platform |

### Product registry integrity

`platform/products/build.mjs --check` fails when a product directory has no manifest, a
manifest violates the schema, ids disagree with `sync/projects.json`, or the generated registry,
public catalogue or showcase data is stale.

### Local release pipeline — `tooling/ci/pipeline.mjs`

```
node tooling/ci/pipeline.mjs --all --install --with-tests
node tooling/ci/pipeline.mjs --app shopping-web --install
```

- resolves products from the generated registry (so it covers new products automatically);
- runs `install → typecheck → build → test` per product, sequentially (resource-conscious);
- skips `db:*` scripts entirely: they can migrate or reset a real database;
- writes `run/releases/<releaseId>.json` with commit SHA, dirty-tree flag, per-step status,
  exit code, duration and the last 40 output lines;
- exits non-zero only on a hard failure; a product with no dependencies installed is recorded
  as `not-verified`, never as passing.

### Hosted CI — `.github/workflows/ci.yml`

`ecosystem` job validates the whole tree and the registry, then a `products` matrix builds nine
workspace products on Node 24. The two nested-repository products are excluded because their
source is not in this repository (see `REPOSITORY-OWNERSHIP.md` §3).

Status: configuration is committed; **[not verified]** it has never run on GitHub. The workflow
does not deploy.

## 3. Deployment architecture (designed, not implemented)

| Environment | Purpose | Trigger | Data |
| --- | --- | --- | --- |
| local | development | developer | local PGlite/SQLite/D1 local |
| preview | per-branch review | CI on PR, manual approval | isolated ephemeral database |
| staging | release candidate | merge to `main` | staging database, production-like |
| production | customers | explicit release approval | production database, backups on |

Required release record for any future deployment (none exist yet): release id, commit SHA,
build artefact digest, environment, migration set applied, approver, start/end time, health-check
result, rollback target.

## 4. Product-by-product deployment readiness

| Product | Build path | Deployment path today |
| --- | --- | --- |
| team-management | Vite + Worker bundle | none configured beyond `deploy.json` intent |
| luxury-hotel | Vite + Worker (`deploy.json`) | none executed |
| revenue-crm | Vite + Worker (`deploy.json`) | none executed |
| shopping-web | Vite static | none executed |
| inventory-management | `tsc --noEmit` + Vite, Node API | none |
| infrastructure-os, school, gym, restaurant, event, workforce | Node API + frontend build | none |

No hosting account, DNS record or production secret was touched.

## 5. Monitoring and rollback (designed)

- **Health:** every product exposes `/api/health` or `/api/v1/health` per the registry; the
  gateway's `aggregateHealth` is the intended aggregator. Not running.
- **Rollback:** redeploy the previous artefact digest recorded in the release record; database
  migrations must be forward-compatible for one release so rollback never needs a down
  migration.
- **Alerting:** none configured. This is a gap, not a claim.

## 6. Source synchronisation supervision (recommended fix for SEC-03)

Current state: a Windows scheduled task (`Essenziat Sync`, limited privileges) runs
`tooling/sync/agent.mjs start --apply` every 5 seconds. It reported a terminated last run and
was not running at phase start.

Recommended, in order:

1. Make the agent write a heartbeat timestamp into `.sync/state.json` on every cycle (already
   close: `lastSyncAt`).
2. Add a tiny supervisor script that fails loudly if the heartbeat is older than 5 minutes, and
   run it from the same task trigger or a second task.
3. Surface the heartbeat in `agent.mjs status` as `stale: true/false` so a human sees the
   difference between "clean" and "not syncing".

Until then, treat `git status` alone as insufficient evidence that the sync is alive.
