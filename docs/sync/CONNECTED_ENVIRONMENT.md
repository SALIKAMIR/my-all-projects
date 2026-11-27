# Connected local development environment

This document describes the connection that actually exists between this folder, Freebuff,
and the page / Cloud project entry — what was verified, what was built, what was tested, and
what remains a platform limitation.

Short version: **this folder is the authoritative source and Freebuff edits it directly.**
The page side is reached through the project's git remote, not by uploading archives.

---

## 1. What the platform actually supports

Everything below was checked against the real installation on this machine and against the
official documentation (`docs.freebuff.page`: *Desktop and Cloud*, *Local to Cloud*,
*Git and deploy*, *Cloud workspaces*). No feature is assumed because its name sounds right.

| Question | Finding | Evidence |
| --- | --- | --- |
| Where does the Desktop project point? | At this real folder. The binding is `my all projects/.freebuff/project-id` → `fe86e6d9-eefc-45b1-9e2b-9bc78702f234`. | The file exists and is read by the agent's status output. |
| Does Desktop store a copy of the project? | No. "Files: your real project folder", "Changes land on your disk: immediately". | Docs, *Desktop and Cloud*. |
| Are uploads needed for Desktop work? | No. The agent reads and writes these files directly. | Every edit in this tree is a real file on disk. |
| Can an uploaded Cloud project be linked to a local folder? | **No.** A Cloud chat works on a copy stored with Freebuff, per chat. Uploading produces an archive (4 GiB compressed / 16 GiB source / 200 000 files). | Docs, *Cloud workspaces* and *Local to Cloud*. |
| Do Cloud changes come back automatically? | **No.** "Changes made in Cloud are not copied back to your folder automatically." | Docs, *Local to Cloud* and *FAQ*. |
| Is there a filesystem watcher, mounted folder, or local-folder connector for a Cloud project entry? | **No such capability is exposed.** The supported seam between local and Cloud is GitHub: connect the repository, and both sides work on the same history. | Docs, *Git and deploy*. |
| Is there an API to push arbitrary files into a Cloud project entry? | **No documented API is exposed to a user or an agent.** The chat-mode project file panel is a separate, capped facility (200 files, 25 MiB each) and is not a folder link. | Source of the wire contract, `desktop-cloud/project-files.ts`. |
| What about the "project entries" panel? | It lists projects; for Desktop-bound projects the entry *is* this folder. There is no second copy to keep in step. | Desktop behaviour, `localProjects` in the Desktop API. |

**Conclusion.** A "persistent, always-on upload channel into the page's project entry" does not
exist as a platform capability, so none was simulated. The genuinely supported architecture is:

```
this folder  ──(Freebuff Desktop, direct read/write)──▶  development
     │
     └──(git remote)──▶  page / Cloud project entry (same repository, same history)
```

---

## 2. Architecture implemented

Four pieces, all in the repository:

| Piece | Path | Role |
| --- | --- | --- |
| Desktop binding | `.freebuff/project-id` | Pre-existing: ties this folder to the project. Untouched. |
| Repository | `.git/` (root), plus two pre-existing application repositories | The recoverable history and the transport. |
| Sync agent | `tooling/sync/agent.mjs` (+ `lib/`) | Observes the folder, journals changes, commits, exchanges with the remote, reports status. |
| Identity map | `sync/projects.json` | Permanent `id → directory` mapping for the eleven applications and the shared layers. |

The agent is dependency-free (Node built-ins only), poll-based, and idle-cheap: one scan of
~1 200 source files per interval, no watcher handles, no native modules, no service, no model.

Polling rather than `fs.watch` is deliberate. It cannot miss a change made while the machine
was asleep or the agent was stopped, it treats rename as remove + add without special cases,
and it needs no recovery logic for duplicate or dropped events.

### Flow of one cycle

1. Scan the tree (source only — exclusions in §6).
2. Diff against the journal in `.sync/state.json`.
3. Record the change set in the journal *before* touching git, so an interrupted cycle is
   resumed rather than forgotten.
4. Stage and commit the changed paths (never the excluded ones, never a nested repository).
5. `git fetch` → if the remote is ahead, rebase; on conflict, **abort the rebase** and record
   the conflict (§7).
6. Push when local history is ahead; a failed push leaves the commits in place and marks
   `pendingPush`, retried on the next cycle.
7. Advance the journal snapshot only after the change is safely in history.

---

## 3. Connected folder and project mapping

Root: `C:\Users\musar\OneDrive\Desktop\my all projects`

| id | local directory | repository |
| --- | --- | --- |
| `team-management` | `applications/team-management` | workspace |
| `infrastructure-os` | `applications/infrastructure-os` | workspace |
| `shopping-web` | `applications/shopping-web` | workspace |
| `school-management` | `applications/school-management` | its own (pre-existing) |
| `luxury-hotel` | `applications/luxury-hotel` | workspace |
| `gym-management` | `applications/gym-management` | its own (pre-existing) |
| `restaurant-management` | `applications/restaurant-management` | workspace |
| `event-venue-management` | `applications/event-venue-management` | workspace |
| `inventory-management` | `applications/inventory-management` | workspace |
| `revenue-crm` | `applications/revenue-crm` | workspace |
| `workforce-hrm-pm` | `applications/workforce-hrm-pm` | workspace |
| `shared-packages` | `shared/packages` | workspace |
| `shared-ui` | `shared/ui` | workspace |
| `platform-services` | `platform` | workspace |
| `infrastructure` | `infrastructure` | workspace |
| `tooling` | `tooling` | workspace |
| `documentation` | `docs` | workspace |

`gym-management` and `school-management` already had their own git repositories and GitHub
remotes (`SALIKAMIR/GYM-management-`, `SALIKAMIR/school-management-`) before the
restructuring. They keep them. They are listed in the root `.gitignore` and recognised by the
agent as separate repositories, so the workspace repository never turns them into submodule
pointers and their history is never rewritten.

A change under `shared/` or `platform/` is reported with the applications that declare the
affected package in their own `package.json` — see `sharedImpact` in the status output. That
is how a shared edit is recognised as touching every consumer, instead of copying code into
the applications.

---

## 4. One-way or bidirectional?

**Bidirectional through the repository, local-first in practice.**

- Local → page: the agent commits and pushes; the page / Cloud side has the same history after
  a pull (or when a Cloud chat is opened on the repository).
- Page → local: a commit made in Cloud is pulled by the next agent cycle, and the local folder
  is updated (rebase, never force).
- Uploaded snapshots and chat handoffs remain one-way: those are platform behaviour, unchanged.

The agent never force-pushes, never rewrites history, and never resolves a conflict on its own.

---

## 5. Automatic, and after a restart

- With `--apply`, publishing is automatic after each detected change batch.
- State survives restarts in `.sync/state.json` (atomic writes). An interrupted cycle is
  resumed; an interrupted rebase is aborted and reported on the next start.
- Unpushed commits are pushed on the next start even if the change happened while the agent was
  not running, because "ahead of upstream" is read from git, not from memory.
- To run it at logon (optional, one command):

  ```powershell
  schtasks /Create /SC ONLOGON /TN "Essenziat Sync" /TR "node \"C:\Users\musar\OneDrive\Desktop\my all projects\tooling\sync\agent.mjs\" start --apply --root \"C:\Users\musar\OneDrive\Desktop\my all projects\"" /F
  ```

  This was **not** registered by this work: it changes system startup state, and the remote it
  would publish to does not exist yet (§11).

---

## 6. What is excluded and why

| Excluded | Reason |
| --- | --- |
| `node_modules/`, `dist/`, `build/`, `out/`, `.next/`, `.turbo/`, `.cache/` | Regenerable from manifests and lockfiles; the single largest source of upload weight. |
| `.git/` internals | The history is transported by git itself, not as files. |
| `.env`, `.env.*`, `.dev.vars`, `*.pem`, `*.key` | Secrets. They must never enter a shared snapshot or an exposed page. |
| `*.db`, `*.db-wal`, `*.db-shm`, `*.sqlite`, `*.sqlite3`, `data-store.json` | Live runtime data. Databases are preserved in place and are never uploaded, replaced or reset. Back them up separately. |
| `.wrangler/`, `.postgres/`, `.data/`, `run/` | Local service state, machine-specific. |
| `*.log`, `*.tsbuildinfo`, `tooling/inventory.json`, `coverage/` | Generated. |
| `.sync/` | The agent's own journal; ignoring it prevents a sync loop. |
| `.freebuff/` | Freebuff's machine-local project marker. |

Kept, deliberately: all source, `package.json`, lockfiles, migrations and schemas, static
assets, `config/env.example` templates, documentation, project scripts, `sync/projects.json`.

`.freebuffignore` applies the same policy to the Freebuff Cloud handoff, which is the one path
where a copy of this folder leaves the machine.

---

## 7. Conflict handling

A conflict means the remote and this folder changed the same file since they last agreed.

1. The agent commits local work first, then fetches and rebases.
2. If the rebase conflicts, it runs `git rebase --abort`. The local worktree and local commits
   are restored exactly; nothing is overwritten and nothing is force-pushed.
3. The conflict is written to `.sync/state.json` with the file list; the cycle exits non-zero
   so a wrapper notices.
4. `node tooling/sync/agent.mjs resolve` prints the resolution options (`git show
   origin/main:<file>` for the remote side, `git checkout origin/main -- <file>` to take it).
5. After resolving, `node tooling/sync/agent.mjs resolve --clear` clears the record and the
   next cycle publishes normally.

Because every state is a commit, both sides are always recoverable: `git show`, `git reflog`,
and `git checkout <sha> -- <file>`.

---

## 8. Connection monitoring

```bash
node tooling/sync/agent.mjs status          # human-readable
node tooling/sync/agent.mjs status --json   # same data, for a script
```

Reports: the connected folder, the Desktop project binding, the git transport (remote, branch,
ahead/behind, pending push), whether the repository exists and which nested repositories are
left alone, the last successful sync, pending added/modified/removed counts with a sample,
failures, conflicts, shared-package impact and per-project pending counts.

Logs: `.sync/sync.log` (append-only, excluded from git). Journal: `.sync/state.json`.

---

## 9. End-to-end test results

`node tooling/sync/test-sync.mjs` builds a throwaway ecosystem (one application, one shared
package, a bare remote, a second checkout standing in for the page side) and drives the real
CLI. No Cloud API is called or claimed.

```
01. PASS  local repository created and initial commit recorded
02. PASS  git remote attached and page checkout cloned
03. PASS  new file propagated local → page
04. PASS  modification propagated
05. PASS  rename reflected (old path gone, new path present)
06. PASS  deletion propagated and remains recoverable from history
07. PASS  restart/idle cycle creates no duplicate commits and keeps the journal
08. PASS  shared-package change detected with dependent application
09. PASS  offline change queued, then published after reconnection
10. PASS  simultaneous edit detected, local kept, remote preserved, rebase aborted
11. PASS  resolved merge published and the agent resumed automatically
12. PASS  secrets, node_modules, runtime databases and logs excluded
13. PASS  application with its own repository recognised and left untouched
14. PASS  persistent agent runs, detects changes, stops and restarts on the same folder
```

The page side of this test is a git checkout of the same remote — the transport Cloud uses for a
repository-backed project. What the test does **not** prove is that a Cloud project entry
refreshes itself without a pull; that mechanism does not exist.

---

## 10. Remaining limitations

1. **No continuous channel into an uploaded Cloud project.** Cloud copies are per chat and are
   refreshed by pulling from the repository, not by this machine pushing files.
2. **The remote exists and is wired.** `origin` is
   `https://github.com/SALIKAMIR/my-all-projects.git` and `main` tracks it. Verified end to end:
   one `--apply` cycle committed `1a5464b`, pushed, and a fresh clone of the remote contained the
   identical file at the identical commit. **The repository is public**; switch it to private in
   *Settings → General → Danger zone* if that is not wanted.
3. **Credentials.** Pushing uses the git credentials already configured on this machine. None
   were read, created or stored by this work.
4. **Two applications are outside the workspace repository** by design, because they already
   have their own. A shared-package change reaches them through their own repositories.
5. **Runtime databases are not synchronised.** That is intentional — see §6.
6. **The agent is registered to start at logon.** Task `Essenziat Sync` (ONLOGON, apply mode,
   every 5s) was created via `tooling/sync/register-sync.ps1` (Task Scheduler cmdlets, because
   `schtasks /TR` cannot quote a command line that contains spaces in both the executable and the
   arguments). It runs as the signed-in user with **limited** (non-elevated) privileges — that is
   enough for file writes and git, and avoids elevated interactive tasks being refused
   (`0x800710E0`) after a desktop session change. It uses the credentials already stored on this
   machine. It does not survive being disabled: re-run the script (or `Start-ScheduledTask`) to
   bring it back.

---

## 11. How to use it

The repository, the remote and the first push are done:

```bash
cd "C:/Users/musar/OneDrive/Desktop/my all projects"
git remote -v          # origin -> https://github.com/SALIKAMIR/my-all-projects.git
git status -sb         # ## main...origin/main
```

In Freebuff: **Settings → Connections → GitHub**, install the app for that repository, then open
a Cloud chat with *Select GitHub repository* → the repository → `main`.

Daily use (the logon task already covers the first line):

```bash
# already running at logon as task "Essenziat Sync" (apply mode, every 5s)
node tooling/sync/agent.mjs status

# one cycle on demand, e.g. from a script or before shutting down
node tooling/sync/agent.mjs once --apply

# start/stop the loop manually (writes a stop sentinel; the loop exits after the current cycle)
node tooling/sync/agent.mjs start --apply
node tooling/sync/agent.mjs stop

# bring the logon task back if it was disabled
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:/Users/musar/OneDrive/Desktop/my all projects/tooling/sync/register-sync.ps1"
```

Without `--apply` the agent only observes and records; it never commits or pushes.

Freebuff itself needs no command: local chats already work directly on this folder, which is
why no upload, no ZIP replacement and no duplicate project entry is involved in development.
