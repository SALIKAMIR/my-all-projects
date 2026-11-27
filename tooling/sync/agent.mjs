#!/usr/bin/env node
/**
 * ESSENZIAT DIGITAL — local synchronisation agent.
 *
 * The local folder is the source of truth. The agent observes it, records every
 * change in a durable journal, and (in --apply mode) commits and exchanges history
 * with the project's git remote, which is the supported transport between this
 * machine and the page / Cloud project entry.
 *
 * It is intentionally dependency-free and poll-based: no watcher to miss events
 * while the machine sleeps, no native addon, no background daemon beyond this
 * process, and no resource use when the tree is unchanged.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import {
  diffSnapshots,
  eventCount,
  findNestedRepos,
  insideAny,
  isIgnored,
  loadProjects,
  scan,
  sharedImpact,
} from './lib/workspace.mjs';
import {
  appendLog,
  clearFailures,
  clearStop,
  loadState,
  pushHistory,
  recordFailure,
  requestStop,
  saveState,
  stopSignal,
} from './lib/journal.mjs';
import * as git from './lib/git.mjs';

const argv = process.argv.slice(2);
const command = argv.find((value) => !value.startsWith('-')) ?? 'status';
const hasFlag = (name) => argv.includes(`--${name}`);
const option = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  const value = index >= 0 ? argv[index + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const ROOT = resolve(option('root', process.cwd()));
const APPLY = hasFlag('apply');
const INIT = hasFlag('init');
const JSON_OUT = hasFlag('json');
const INTERVAL = Math.max(2, Number(option('interval', '5')) || 5);

const stamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const unique = (values) => [...new Set(values)].sort();

function readProjectId() {
  for (const candidate of ['project-id', '.freebuff/project-id']) {
    const file = join(ROOT, candidate);
    if (existsSync(file)) {
      try {
        return readFileSync(file, 'utf8').trim();
      } catch {
        return null;
      }
    }
  }
  return null;
}

function filterNested(paths, nested) {
  return paths.filter((rel) => !insideAny(rel, nested) && !isIgnored(rel));
}

function summarise(events) {
  const parts = [];
  if (events.added.length) parts.push(`${events.added.length} added`);
  if (events.modified.length) parts.push(`${events.modified.length} modified`);
  if (events.removed.length) parts.push(`${events.removed.length} removed`);
  return parts.join(', ') || 'no changes';
}

function describePaths(events, limit = 5) {
  const all = [...events.added, ...events.modified, ...events.removed];
  if (all.length <= limit) return all;
  return [...all.slice(0, limit), `+${all.length - limit} more`];
}

/**
 * One observation/exchange cycle. Safe to call repeatedly; a cycle that is
 * interrupted leaves the journal describing what still has to happen.
 */
function cycle({ apply, init }) {
  const startedAt = new Date().toISOString();
  const state = loadState(ROOT);
  const previous = new Map(Object.entries(state.snapshot ?? {}));
  const next = scan(ROOT);
  const events = diffSnapshots(previous, next);
  const nested = findNestedRepos(ROOT);

  const result = {
    root: ROOT,
    startedAt,
    finishedAt: null,
    mode: apply ? 'apply' : 'observe',
    events,
    nestedRepositories: nested,
    committed: false,
    commitMessage: null,
    pulled: false,
    pushed: false,
    conflicts: [],
    errors: [],
    pendingPush: false,
  };

  state.pending = {
    added: unique([...(state.pending?.added ?? []), ...events.added]),
    modified: unique([...(state.pending?.modified ?? []), ...events.modified]),
    removed: unique([...(state.pending?.removed ?? []), ...events.removed]),
  };

  if (apply && git.isRepo(ROOT) && git.rebaseInProgress(ROOT)) {
    // A previous exchange was interrupted mid-rebase. The local commits are intact;
    // restoring the worktree is the only safe move, and it is recorded.
    git.abortRebase(ROOT);
    appendLog(ROOT, 'recovered: aborted an interrupted rebase, local history preserved');
    pushHistory(state, 'recover', 'aborted interrupted rebase');
  }

  if (!apply) {
    saveState(ROOT, state);
    result.finishedAt = new Date().toISOString();
    result.pendingPush = Boolean(state.pendingPush);
    return result;
  }

  if (!git.isRepo(ROOT)) {
    if (!init) {
      const message = 'no git repository at the workspace root; run `agent.mjs once --apply --init` once to create the local history';
      result.errors.push(message);
      recordFailure(state, 'init', message);
      saveState(ROOT, state);
      result.finishedAt = new Date().toISOString();
      return result;
    }
    const created = git.initRepo(ROOT);
    if (!created.ok) {
      const message = `git init failed: ${created.stderr || created.error}`;
      result.errors.push(message);
      recordFailure(state, 'init', message);
      saveState(ROOT, state);
      result.finishedAt = new Date().toISOString();
      return result;
    }
    appendLog(ROOT, `initialised a repository at ${ROOT}`);
  }

  const candidates = filterNested([...events.added, ...events.modified, ...events.removed], nested);
  // The repository's own .gitignore is authoritative: never hand git a path it refuses.
  const ignored = git.ignoredPaths(ROOT, candidates);
  const paths = candidates.filter((rel) => !ignored.has(rel));
  if (paths.length > 0) {
    const staged = git.stage(ROOT, paths);
    if (!staged.ok) {
      const message = `git add failed: ${staged.stderr || staged.error}`;
      result.errors.push(message);
      recordFailure(state, 'stage', message);
    } else if (git.staged(ROOT)) {
      // Describe what is actually staged, not every path that looked changed.
      const stats = git.stagedStats(ROOT);
      const parts = [];
      if (stats.added) parts.push(`${stats.added} added`);
      if (stats.modified) parts.push(`${stats.modified} modified`);
      if (stats.removed) parts.push(`${stats.removed} removed`);
      const detail = parts.join(', ') || 'changes';
      const message = `sync: ${detail}`;
      const committed = git.commit(ROOT, message);
      if (committed.ok) {
        result.committed = true;
        result.commitMessage = message;
        appendLog(ROOT, `committed ${detail}`);
        pushHistory(state, 'commit', detail);
      } else {
        const error = `git commit failed: ${committed.stderr || committed.error}`;
        result.errors.push(error);
        recordFailure(state, 'commit', error);
      }
    }
  }

  // The snapshot only advances once the change is in history, so a failed commit
  // is observed again next cycle instead of being forgotten.
  if (!result.errors.some((entry) => entry.startsWith('git '))) {
    state.snapshot = Object.fromEntries(next);
    state.pending = { added: [], modified: [], removed: [] };
  }

  const remote = git.remoteUrl(ROOT);
  if (!remote) {
    result.pendingPush = false;
    state.pendingPush = false;
    pushHistory(state, 'local-only', 'no origin remote configured');
  } else {
    const fetched = git.fetch(ROOT);
    if (!fetched.ok) {
      const message = `fetch failed: ${fetched.stderr || fetched.error}`;
      result.errors.push(message);
      recordFailure(state, 'fetch', message);
      state.pendingPush = git.logCount(ROOT) > 0;
    } else {
      if (git.upstreamExists(ROOT)) {
        const divergence = git.divergence(ROOT);
        if (divergence && divergence.behind > 0) {
          const rebased = git.rebaseOnto(ROOT, '@{u}');
          if (!rebased.ok) {
            if (git.rebaseInProgress(ROOT)) git.abortRebase(ROOT);
            const entry = {
              at: new Date().toISOString(),
              stage: 'rebase',
              files: rebased.conflicts,
              message:
                'The remote and this folder changed the same files. Local history was restored untouched; resolve the files listed here, then commit and run the agent again.',
            };
            state.conflicts = [...(state.conflicts ?? []).filter((item) => item.stage !== 'rebase'), entry];
            result.conflicts = rebased.conflicts;
            appendLog(ROOT, `conflict: ${rebased.conflicts.join(', ') || 'unknown files'}`);
            pushHistory(state, 'conflict', rebased.conflicts.join(', ') || 'unknown');
            state.lastSyncOk = false;
            saveState(ROOT, state);
            result.finishedAt = new Date().toISOString();
            return result;
          }
          result.pulled = true;
          pushHistory(state, 'pull', 'rebased onto origin');
        }
      }

      const ahead = git.divergence(ROOT)?.ahead ?? git.logCount(ROOT);
      if (ahead > 0 || !git.upstreamExists(ROOT)) {
        const pushed = git.push(ROOT);
        if (pushed.ok) {
          result.pushed = true;
          state.pendingPush = false;
          state.conflicts = (state.conflicts ?? []).filter((item) => item.stage !== 'push');
          pushHistory(state, 'push', `${ahead} commit(s) published`);
          appendLog(ROOT, `pushed ${ahead} commit(s)`);
        } else {
          const message = `push failed: ${pushed.stderr || pushed.error}`;
          result.errors.push(message);
          recordFailure(state, 'push', message);
          state.pendingPush = true;
        }
      }
    }
  }

  state.lastSyncAt = new Date().toISOString();
  state.lastSyncOk = result.errors.length === 0 && result.conflicts.length === 0 && !state.pendingPush;
  if (state.lastSyncOk) clearFailures(state);
  result.pendingPush = Boolean(state.pendingPush);
  saveState(ROOT, state);
  result.finishedAt = new Date().toISOString();
  return result;
}

/**
 * Pending work as the repository sees it. Git is authoritative whenever it is
 * available: it also covers commits and edits made outside this agent (an IDE,
 * a manual `git commit`, a pull), which a snapshot alone cannot know about.
 */
function pendingView(nested) {
  if (git.isRepo(ROOT)) {
    const entries = git
      .statusEntries(ROOT)
      .filter((entry) => !insideAny(entry.path, nested) && !isIgnored(entry.path));
    const view = { added: [], modified: [], removed: [], source: 'git' };
    for (const entry of entries) {
      if (entry.code === '??') view.added.push(entry.path);
      else if (entry.code.includes('D')) view.removed.push(entry.path);
      else view.modified.push(entry.path);
    }
    return view;
  }
  const state = loadState(ROOT);
  const events = diffSnapshots(new Map(Object.entries(state.snapshot ?? {})), scan(ROOT));
  return { ...events, source: 'snapshot' };
}

function projectStatus(state, events, nested) {
  const map = loadProjects(ROOT);
  if (!map) return null;
  const changed = [...events.added, ...events.modified, ...events.removed];
  return map.projects.map((project) => {
    const exists = existsSync(join(ROOT, project.path));
    const own = project.repository === 'own' || insideAny(project.path, nested);
    const touched = changed.filter((rel) => rel === project.path || rel.startsWith(`${project.path}/`));
    return {
      id: project.id,
      kind: project.kind,
      path: project.path,
      exists,
      repository: own ? 'own' : 'workspace',
      pendingChanges: touched.length,
      sample: touched.slice(0, 3),
    };
  });
}

function status() {
  const state = loadState(ROOT);
  const nested = findNestedRepos(ROOT);
  const events = pendingView(nested);
  const isRepo = git.isRepo(ROOT);
  const remote = isRepo ? git.remoteUrl(ROOT) : null;
  const divergence = isRepo && git.upstreamExists(ROOT) ? git.divergence(ROOT) : null;
  const agent = state.agent ?? null;
  let agentRunning = false;
  if (agent?.pid) {
    try {
      process.kill(agent.pid, 0);
      agentRunning = true;
    } catch (error) {
      // An elevated process (e.g. started by Task Scheduler) cannot be
      // signalled from a non-elevated shell: that throws EPERM, not ESRCH.
      // Treat a permission error as "running"; only a missing process is dead.
      const code = error && error.code;
      const message = String((error && error.message) || '');
      agentRunning = code === 'EPERM' || /operation not permitted|access is denied|eperm/i.test(message);
    }
  }

  const payload = {
    root: ROOT,
    desktopBinding: readProjectId(),
    pageConnection: remote
      ? { transport: 'git', remote, branch: isRepo ? git.branch(ROOT) : null, ...(divergence ?? { ahead: 0, behind: 0 }), pendingPush: Boolean(state.pendingPush) }
      : { transport: null, remote: null, note: 'No origin remote: history is local only and nothing reaches the page yet.' },
    repository: { present: isRepo, nested },
    lastSyncAt: state.lastSyncAt,
    lastSyncOk: state.lastSyncOk,
    agent: agent ? { ...agent, running: agentRunning } : null,
    pendingChanges: {
      total: eventCount(events),
      added: events.added.length,
      modified: events.modified.length,
      removed: events.removed.length,
      source: events.source,
      sample: describePaths(events, 8),
    },
    failures: state.failures ?? [],
    conflicts: state.conflicts ?? [],
    sharedImpact: sharedImpact(ROOT, [...events.added, ...events.modified, ...events.removed]),
    projects: projectStatus(state, events, nested),
    recentHistory: (state.history ?? []).slice(-8),
    stopRequested: existsSync(stopSignal(ROOT)),
  };

  if (JSON_OUT) {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return payload;
  }

  const lines = [];
  lines.push('ESSENZIAT DIGITAL — local ↔ page connection');
  lines.push(`folder            ${payload.root}`);
  lines.push(`desktop binding   ${payload.desktopBinding ? `project ${payload.desktopBinding}` : 'not found'}`);
  lines.push(
    payload.pageConnection.remote
      ? `page transport    git ${payload.pageConnection.remote} (${payload.pageConnection.branch}, ahead ${payload.pageConnection.ahead ?? 0}, behind ${payload.pageConnection.behind ?? 0})`
      : 'page transport    none — no origin remote configured (local history only)',
  );
  lines.push(`repository        ${isRepo ? 'present' : 'missing'}${nested.length ? `, nested: ${nested.join(', ')}` : ''}`);
  lines.push(`last sync         ${state.lastSyncAt ? `${stampDate(state.lastSyncAt)} ${state.lastSyncOk ? 'ok' : 'with problems'}` : 'never'}`);
  lines.push(
    payload.agent
      ? `agent             ${payload.agent.running ? 'running' : 'not running'} (pid ${payload.agent.pid}, ${payload.agent.mode} mode, every ${payload.agent.intervalSeconds}s, since ${stampDate(payload.agent.startedAt)})`
      : 'agent             not running — start it with `agent.mjs start --apply`',
  );
  lines.push(`pending changes   ${payload.pendingChanges.total} (${payload.pendingChanges.added} added, ${payload.pendingChanges.modified} modified, ${payload.pendingChanges.removed} removed)`);
  if (payload.pendingChanges.total) lines.push(`  ${payload.pendingChanges.sample.join('\n  ')}`);
  if (state.pendingPush) lines.push('pending push      yes — local commits are waiting for the remote');
  if (payload.conflicts.length) {
    for (const conflict of payload.conflicts) {
      lines.push(`conflict          ${conflict.files?.join(', ') || 'unknown'}`);
      lines.push(`  ${conflict.message}`);
    }
  }
  if (payload.failures.length) {
    const last = payload.failures[payload.failures.length - 1];
    lines.push(`last failure      ${last.stage}: ${last.message}`);
  }
  if (payload.sharedImpact.sharedChanges.length) {
    lines.push(`shared changes    ${payload.sharedImpact.sharedChanges.join(', ')}`);
    lines.push(
      `affected apps     ${payload.sharedImpact.affectedApplications.map((app) => app.id).join(', ') || 'none declared'}`,
    );
  }
  if (payload.projects) {
    lines.push('');
    const width = Math.max(...payload.projects.map((project) => project.id.length));
    for (const project of payload.projects) {
      const marker = project.exists ? ' ' : '!';
      const repo = project.repository === 'own' ? 'own repo' : 'workspace';
      lines.push(`${marker}${project.id.padEnd(width)}  ${String(project.pendingChanges).padStart(3)} pending  ${repo}`);
    }
  }
  process.stdout.write(`${lines.join('\n')}\n`);
  return payload;
}

function stampDate(value) {
  return String(value).replace('T', ' ').replace(/\..*$/, 'Z');
}

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

async function loop() {
  // A previous `stop` left a sentinel behind; this run is an explicit start.
  clearStop(ROOT);
  const state = loadState(ROOT);
  state.agent = { pid: process.pid, startedAt: new Date().toISOString(), mode: APPLY ? 'apply' : 'observe', intervalSeconds: INTERVAL };
  saveState(ROOT, state);
  appendLog(ROOT, `agent started (pid ${process.pid}, ${APPLY ? 'apply' : 'observe'} mode, every ${INTERVAL}s)`);
  process.stdout.write(`ESSENZIAT sync agent running on ${ROOT}\n  mode: ${APPLY ? 'apply (commits and exchanges with the remote)' : 'observe (records changes only; pass --apply to publish)'}\n  interval: ${INTERVAL}s — Ctrl+C or \`agent.mjs stop\` to exit\n`);

  let running = true;
  const shutdown = () => {
    running = false;
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  while (running) {
    if (existsSync(stopSignal(ROOT))) {
      appendLog(ROOT, 'stop requested');
      break;
    }
    const started = Date.now();
    try {
      const result = cycle({ apply: APPLY, init: INIT });
      const summary = summarise(result.events);
      const flags = [
        result.committed ? 'committed' : null,
        result.pulled ? 'pulled' : null,
        result.pushed ? 'pushed' : null,
        result.conflicts.length ? `conflict:${result.conflicts.length}` : null,
        result.errors.length ? `error:${result.errors.length}` : null,
      ].filter(Boolean);
      process.stdout.write(`[${stamp()}] ${summary}${flags.length ? ` — ${flags.join(', ')}` : ''}\n`);
      if (result.errors.length) for (const error of result.errors) process.stdout.write(`           ${error}\n`);
    } catch (error) {
      appendLog(ROOT, `cycle crashed: ${error?.stack ?? error}`);
      process.stdout.write(`[${stamp()}] cycle failed: ${error?.message ?? error}\n`);
    }
    const elapsed = Date.now() - started;
    await sleep(Math.max(500, INTERVAL * 1000 - elapsed));
  }

  const latest = loadState(ROOT);
  latest.agent = null;
  saveState(ROOT, latest);
  appendLog(ROOT, 'agent stopped');
  process.stdout.write('agent stopped; journal kept in .sync/state.json\n');
}

function resolveConflict() {
  const state = loadState(ROOT);
  if (hasFlag('clear')) {
    const cleared = (state.conflicts ?? []).length;
    state.conflicts = [];
    clearFailures(state);
    state.pendingPush = false;
    pushHistory(state, 'resolve', `${cleared} conflict record(s) cleared after manual resolution`);
    saveState(ROOT, state);
    process.stdout.write(`cleared ${cleared} conflict record(s); the next cycle re-examines the tree\n`);
    return;
  }
  const conflicts = state.conflicts ?? [];
  if (conflicts.length === 0) {
    process.stdout.write('no unresolved conflicts recorded\n');
    return;
  }
  for (const conflict of conflicts) {
    process.stdout.write(`conflict (${conflict.stage}) at ${conflict.at}\n  files: ${conflict.files?.join(', ') || 'unknown'}\n`);
    process.stdout.write('  keep local:   the local file is untouched; copy the remote side from `git show origin/main:<file>` if you need it\n');
    process.stdout.write('  take remote:  git checkout origin/main -- <file>  (then commit)\n');
  }
  process.stdout.write('after resolving, run: node tooling/sync/agent.mjs resolve --clear\n');
}

for (const stream of [process.stdout, process.stderr]) {
  if (stream && typeof stream.on === 'function') {
    stream.on('error', () => {
      /* A scheduled task has no console: stdout/stderr writes can raise EPIPE.
         Swallowing keeps the daemon alive instead of crashing the whole loop. */
    });
  }
}

function main() {
  if (!existsSync(ROOT)) {
    process.stderr.write(`root does not exist: ${ROOT}\n`);
    process.exitCode = 2;
    return;
  }
  switch (command) {
    case 'status': {
      const payload = status();
      if (!JSON_OUT && payload.conflicts.length) process.stdout.write('\nrun `agent.mjs resolve` for resolution steps\n');
      break;
    }
    case 'once': {
      const result = cycle({ apply: APPLY, init: INIT });
      if (JSON_OUT) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      else {
        process.stdout.write(`[${stamp()}] ${summarise(result.events)}\n`);
        process.stdout.write(`  mode: ${result.mode}${result.committed ? ', committed' : ''}${result.pulled ? ', pulled' : ''}${result.pushed ? ', pushed' : ''}\n`);
        for (const error of result.errors) process.stdout.write(`  error: ${error}\n`);
        for (const conflict of result.conflicts) process.stdout.write(`  conflict: ${conflict}\n`);
        if (result.nestedRepositories.length) process.stdout.write(`  separate repositories (not touched): ${result.nestedRepositories.join(', ')}\n`);
      }
      if (result.errors.length || result.conflicts.length) process.exitCode = 1;
      break;
    }
    case 'start':
      loop().catch((error) => {
        process.stderr.write(`${error?.stack ?? error}\n`);
        process.exitCode = 1;
      });
      break;
    case 'stop':
      requestStop(ROOT);
      appendLog(ROOT, 'stop signal written');
      process.stdout.write('stop signal written; a running agent exits after the current cycle\n');
      break;
    case 'resolve':
      resolveConflict();
      break;
    default:
      process.stderr.write(`unknown command: ${command}\nusage: agent.mjs <status|once|start|stop|resolve> [--root <dir>] [--apply] [--init] [--json] [--interval <s>] [--clear]\n`);
      process.exitCode = 2;
  }
}

main();
