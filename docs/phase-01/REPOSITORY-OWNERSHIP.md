# Repository ownership and source of truth

Captured from the working tree at this commit. Nothing here is assumed from earlier reports.

## 1. Repository map

| Repository | Path | Remote | Branch | Role |
| --- | --- | --- | --- | --- |
| Workspace (ecosystem) | `.` | `https://github.com/SALIKAMIR/my-all-projects.git` | `main` | 9 applications + shared + platform + infrastructure + tooling + docs + showcase |
| GYM OS (nested) | `applications/gym-management` | `https://github.com/SALIKAMIR/GYM-management-.git` | `main` | own history, own remote |
| School OS (nested) | `applications/school-management` | `https://github.com/SALIKAMIR/school-management-.git` | `main` | own history, own remote |

The workspace repository tracks **1,212 files**. `applications/gym-management/` and
`applications/school-management/` are excluded by `.gitignore` on purpose: they already had
their own repositories and were not converted into submodules.

## 2. Ownership map

| Product id | Source path | Repository | Database owner |
| --- | --- | --- | --- |
| team-management | `applications/team-management` | workspace | none |
| infrastructure-os | `applications/infrastructure-os` | workspace | PGlite/PostgreSQL scope `infrastructure-os` |
| shopping-web | `applications/shopping-web` | workspace | none |
| school-management | `applications/school-management` | own | PostgreSQL scope `school-management` |
| luxury-hotel | `applications/luxury-hotel` | workspace | D1 scope `luxury-hotel` |
| gym-management | `applications/gym-management` | own | PostgreSQL scope `gym-management` |
| restaurant-management | `applications/restaurant-management` | workspace | PostgreSQL scope `restaurant-management` |
| event-venue-management | `applications/event-venue-management` | workspace | PostgreSQL scope `event-venue-management` |
| inventory-management | `applications/inventory-management` | workspace | SQLite scope `inventory-management` |
| revenue-crm | `applications/revenue-crm` | workspace | D1 scope `revenue-crm` |
| workforce-hrm-pm | `applications/workforce-hrm-pm` | workspace | PostgreSQL/JSON scope `workforce-hrm-pm` |

`sync/projects.json` is the authoritative identity map. Product ids never change; directory,
page and repository names derive from them. `platform/products/build.mjs` fails if a manifest
id is missing from that file or points at a different directory.

## 3. Critical finding — two products have no current backup

Evidence, observed now:

```
$ git -C applications/gym-management log --oneline -1
83060ec Initial commit - Essenziat Gym OS
$ git -C applications/gym-management status --porcelain | wc -l
… hundreds of " D " entries (old apps/* layout deleted, new backend/frontend layout untracked)
```

The same pattern applies to `applications/school-management` (`b8a4564 Initial commit`).

Consequences:

1. Both nested repositories still describe the **pre-restructure** layout (`apps/server`,
   `apps/desktop`, `apps/api`, …). The current source — `backend/`, `frontend/`, `desktop/`,
   `shared/`, `packages/` — exists only as uncommitted/untracked files on this machine.
2. Because `.gitignore` excludes these two directories, the workspace repository does not back
   them up either. The public GitHub remotes for both are therefore **stale**, and a disk loss
   would destroy the current source of two products.
3. This also means `git status` in the workspace repo stays clean while two applications have
   large uncommitted changes. That is a monitoring blind spot.

Recommended action (requires your authorisation because it rewrites the working state of two
repositories):

```bash
cd "applications/gym-management" && git add -A && git commit -m "restructure: backend/frontend/desktop layout"
cd "../school-management" && git add -A && git commit -m "restructure: backend/frontend/mobile layout"
# then push each to its own remote when you are ready
```

Not performed here: committing or pushing another repository's pending restructure is an
ownership decision, not a tooling fix.

## 4. Branch strategy

| Branch | Purpose | Protection |
| --- | --- | --- |
| `main` | the only long-lived branch; every product ships from it | **not verifiable** — GitHub returned `401` to an unauthenticated protection query |
| `sync/*` | created by the sync agent when it needs an isolated commit line | none |

Rules in force:

- `main` must stay buildable: ecosystem validation runs before any push in CI.
- Product work happens in the product's own directory; a change that spans products must say
  so in the commit body.
- Commit convention: `sync: N added|modified|removed` for agent commits; imperative subject for
  human commits; body states why, not what.
- History is never rewritten. The sync agent rebases and aborts on conflict instead of forcing.

## 5. Secret protection

| Control | State |
| --- | --- |
| Tracked `.env` files | **none** (verified with `git ls-files`) |
| Tracked private keys / certificates | **none** |
| Historical key material (`BEGIN … PRIVATE KEY`, `sk_live_`, `AKIA`) | **0 commits** (verified with `git log -S`) |
| Environment validation | `tooling/validation/validate-env.mjs` fails on a committed env file |
| Local env files present | 2, both git-ignored and excluded from exports |
| Repository visibility | **PUBLIC** — see `SECURITY-BASELINE.md` finding SEC-01 |

## 6. Recovery

- **Lost local file:** `git checkout -- <path>` from the workspace repository, or
  `git -C applications/<app> checkout -- <path>` for the two nested repositories (only for
  files that are committed there).
- **Bad sync commit:** `git revert <sha>` on `main`; the sync agent never force-pushes.
- **Sync conflict:** `node tooling/sync/agent.mjs resolve --root .` after inspecting the
  conflict; the agent aborts rather than overwriting.
- **Agent stopped:** `node tooling/sync/agent.mjs status --root .`, then start the
  `Essenziat Sync` scheduled task.
- **Full clone:** `git clone https://github.com/SALIKAMIR/my-all-projects.git`, then clone the
  two nested repositories into their directories (currently stale — see §3).

## 7. Sync configuration

| Setting | Value |
| --- | --- |
| Agent | `tooling/sync/agent.mjs` (dependency-free, poll-based) |
| Mode | `start --apply` |
| Interval | 5 s |
| Journal / state | `.sync/journal.json`, `.sync/state.json` (git-ignored) |
| Log | `.sync/sync.log` (bounded) |
| Scheduled task | `Essenziat Sync`, run level **Limited** |
| Last recorded sync | `ddf4efe` lineage, status `ok`, 0 pending |

Known weakness: the scheduled task's last result was `-1073741510` (terminated), and the agent
was not running when this phase started. Source sync therefore depends on a process that can
stop without an alert. See `CI-CD-ARCHITECTURE.md` §6 for the recommended supervisor.
