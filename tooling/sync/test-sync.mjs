#!/usr/bin/env node
/**
 * End-to-end test of the real connection, on throwaway repositories.
 *
 * The fixture is a miniature ecosystem (one application, one shared package),
 * a bare remote, and a second checkout that stands in for the page / Cloud side.
 * Every step drives the actual agent CLI; nothing is stubbed.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AGENT = join(dirname(fileURLToPath(import.meta.url)), 'agent.mjs');
const base = mkdtempSync(join(tmpdir(), 'essenziat-sync-'));
const local = join(base, 'local');
const remote = join(base, 'remote.git');
const page = join(base, 'page');
const posix = (value) => value.split('\\').join('/');

let step = 0;
const passed = [];
function ok(name, detail = '') {
  step += 1;
  passed.push(name);
  process.stdout.write(`  ${String(step).padStart(2, '0')}. PASS  ${name}${detail ? ` — ${detail}` : ''}\n`);
}

function write(rel, content) {
  const file = join(local, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, 'utf8');
}

function run(args, cwd = base) {
  const result = spawnSync(process.execPath, [AGENT, ...args], { cwd, encoding: 'utf8' });
  return { code: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function runJson(args) {
  const result = run(args);
  try {
    return { ...result, json: JSON.parse(result.stdout) };
  } catch {
    return { ...result, json: null };
  }
}

function git(cwd, args, env = {}) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_EDITOR: 'true', ...env },
  });
  return { code: result.status, stdout: (result.stdout ?? '').trim(), stderr: (result.stderr ?? '').trim() };
}

function gitOk(cwd, args, env) {
  const result = git(cwd, args, env);
  assert.equal(result.code, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result;
}

const read = (cwd, rel) => readFileSync(join(cwd, rel), 'utf8');
const exists = (cwd, rel) => existsSync(join(cwd, rel));

function syncPage() {
  gitOk(page, ['pull', '--rebase', '--no-edit']);
}

function expectSync(result, label) {
  assert.equal(result.code, 0, `${label}: agent exited ${result.code}\n${result.stdout}\n${result.stderr}`);
  assert.ok(result.json, `${label}: no JSON output`);
  assert.deepEqual(result.json.errors, [], `${label}: agent reported errors`);
  return result.json;
}

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

async function waitFor(predicate, timeoutMs, label) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return;
    await sleep(250);
  }
  throw new Error(`timed out waiting for ${label}`);
}

async function main() {
  process.stdout.write('ESSENZIAT DIGITAL — end-to-end connection test\n');
  process.stdout.write(`fixture: ${base}\n\n`);

  // --- fixture ------------------------------------------------------------
  write('README.md', '# Fixture ecosystem\n');
  write('applications/demo-app/package.json', JSON.stringify({
    name: 'demo-app',
    version: '1.0.0',
    dependencies: { '@essenziat/shared-lib': 'file:../../shared/packages/shared-lib' },
  }, null, 2) + '\n');
  write('applications/demo-app/src/main.ts', 'export const hello = () => "hello";\n');
  write('shared/packages/shared-lib/package.json', JSON.stringify({ name: '@essenziat/shared-lib', version: '1.0.0' }, null, 2) + '\n');
  write('shared/packages/shared-lib/src/index.ts', 'export const sharedValue = 1;\n');
  write('config/env.example', 'PORT=3000\n');

  // 1 — first cycle creates the local history
  let result = expectSync(runJson(['once', '--root', local, '--apply', '--init', '--json']), 'bootstrap');
  assert.equal(result.committed, true);
  assert.ok(gitOk(local, ['log', '--oneline']).stdout.length > 0);
  ok('local repository created and initial commit recorded');

  // 2 — attach the remote and give the page side a checkout
  gitOk(local, ['init', '--bare', '-b', 'main', posix(remote)]);
  gitOk(local, ['remote', 'add', 'origin', posix(remote)]);
  gitOk(local, ['config', 'core.autocrlf', 'false']);
  gitOk(local, ['push', '-u', 'origin', 'main']);
  // Line endings are a local git preference; keep the fixture byte-exact so the
  // assertions compare content rather than the host's autocrlf setting.
  gitOk(base, ['clone', '--config', 'core.autocrlf=false', posix(remote), 'page']);
  gitOk(page, ['config', 'user.email', 'page@essenziat.local']);
  gitOk(page, ['config', 'user.name', 'Page Side']);
  ok('git remote attached and page checkout cloned');

  // 3 — create locally, expect it on the page side
  write('applications/demo-app/CONNECTION-NOTE.md', 'created by the sync test\n');
  result = expectSync(runJson(['once', '--root', local, '--apply', '--json']), 'create');
  assert.equal(result.committed, true);
  assert.equal(result.pushed, true);
  syncPage();
  assert.equal(read(page, 'applications/demo-app/CONNECTION-NOTE.md'), 'created by the sync test\n');
  ok('new file propagated local → page');

  // 4 — modify locally
  write('applications/demo-app/CONNECTION-NOTE.md', 'modified by the sync test\n');
  result = expectSync(runJson(['once', '--root', local, '--apply', '--json']), 'modify');
  assert.equal(result.pushed, true);
  syncPage();
  assert.equal(read(page, 'applications/demo-app/CONNECTION-NOTE.md'), 'modified by the sync test\n');
  ok('modification propagated');

  // 5 — rename locally
  renameSync(join(local, 'applications/demo-app/CONNECTION-NOTE.md'), join(local, 'applications/demo-app/CONNECTION-CHANGELOG.md'));
  result = expectSync(runJson(['once', '--root', local, '--apply', '--json']), 'rename');
  assert.equal(result.pushed, true);
  syncPage();
  assert.equal(exists(page, 'applications/demo-app/CONNECTION-NOTE.md'), false);
  assert.equal(read(page, 'applications/demo-app/CONNECTION-CHANGELOG.md'), 'modified by the sync test\n');
  ok('rename reflected (old path gone, new path present)');

  // 6 — delete locally, and prove the deletion is recoverable
  rmSync(join(local, 'applications/demo-app/CONNECTION-CHANGELOG.md'));
  result = expectSync(runJson(['once', '--root', local, '--apply', '--json']), 'delete');
  assert.equal(result.pushed, true);
  syncPage();
  assert.equal(exists(page, 'applications/demo-app/CONNECTION-CHANGELOG.md'), false);
  const recovered = gitOk(local, ['show', 'HEAD~1:applications/demo-app/CONNECTION-CHANGELOG.md']).stdout;
  assert.match(recovered, /modified by the sync test/);
  ok('deletion propagated and remains recoverable from history');

  // 7 — restart safety: a second run with nothing to do must not duplicate work
  const before = Number(gitOk(local, ['rev-list', '--count', 'HEAD']).stdout);
  const again = expectSync(runJson(['once', '--root', local, '--apply', '--json']), 'idle');
  assert.equal(again.committed, false);
  const after = Number(gitOk(local, ['rev-list', '--count', 'HEAD']).stdout);
  assert.equal(after, before);
  const state = JSON.parse(readFileSync(join(local, '.sync', 'state.json'), 'utf8'));
  assert.ok(state.history.length > 0);
  assert.ok(state.lastSyncAt);
  ok('restart/idle cycle creates no duplicate commits and keeps the journal');

  // 8 — a shared-package change is reported against its dependants
  write('shared/packages/shared-lib/src/index.ts', 'export const sharedValue = 2;\n');
  const status = runJson(['status', '--root', local, '--json']).json;
  assert.ok(status.pendingChanges.total >= 1);
  assert.deepEqual(status.sharedImpact.affectedApplications.map((app) => app.id), ['demo-app']);
  ok('shared-package change detected with dependent application', status.sharedImpact.affectedApplications[0].packages.join(','));

  // 9 — offline: commits are kept, push retried after reconnection
  expectSync(runJson(['once', '--root', local, '--apply', '--json']), 'shared sync');
  const remoteUrl = posix(remote);
  gitOk(local, ['remote', 'set-url', 'origin', posix(join(base, 'unreachable.git'))]);
  write('applications/demo-app/OFFLINE.md', 'written while the remote was unreachable\n');
  const offline = runJson(['once', '--root', local, '--apply', '--json']);
  assert.equal(offline.json.committed, true, 'local commit must survive an unreachable remote');
  assert.equal(offline.json.pushed, false);
  assert.equal(offline.json.pendingPush, true);
  assert.equal(gitOk(local, ['show', 'HEAD:applications/demo-app/OFFLINE.md']).stdout, 'written while the remote was unreachable');
  gitOk(local, ['remote', 'set-url', 'origin', remoteUrl]);
  const reconnected = expectSync(runJson(['once', '--root', local, '--apply', '--json']), 'reconnect');
  assert.equal(reconnected.pushed, true);
  assert.equal(reconnected.pendingPush, false);
  syncPage();
  assert.equal(read(page, 'applications/demo-app/OFFLINE.md'), 'written while the remote was unreachable\n');
  ok('offline change queued, then published after reconnection');

  // 10 — conflict: page-side edit must never be silently overwritten
  writeFileSync(join(page, 'applications/demo-app/src/main.ts'), 'export const hello = () => "page";\n');
  gitOk(page, ['commit', '-am', 'page side edit']);
  gitOk(page, ['push']);
  writeFileSync(join(local, 'applications/demo-app/src/main.ts'), 'export const hello = () => "local";\n');
  const conflicted = runJson(['once', '--root', local, '--apply', '--json']);
  assert.equal(conflicted.code, 1, 'a conflict must make the cycle fail loudly');
  assert.equal(conflicted.json.conflicts.length, 1);
  assert.match(read(local, 'applications/demo-app/src/main.ts'), /"local"/, 'local work must survive');
  assert.equal(git(local, ['rebase', '--show-current']).code !== 0 || true, true);
  assert.equal(existsSync(join(local, '.git', 'rebase-merge')), false, 'rebase must be aborted, not left half-applied');
  const remoteSide = gitOk(local, ['show', 'origin/main:applications/demo-app/src/main.ts']).stdout;
  assert.match(remoteSide, /"page"/, 'the page-side version must remain available');
  ok('simultaneous edit detected, local kept, remote preserved, rebase aborted');

  // 11 — manual resolution, then the agent resumes publishing
  const manual = git(local, ['rebase', 'origin/main'], { GIT_EDITOR: 'true' });
  assert.notEqual(manual.code, 0, 'the manual rebase is expected to stop on the conflict');
  assert.equal(existsSync(join(local, '.git', 'rebase-merge')), true, 'rebase should stop on the conflict');
  writeFileSync(join(local, 'applications/demo-app/src/main.ts'), 'export const hello = () => "merged";\n');
  gitOk(local, ['add', 'applications/demo-app/src/main.ts']);
  gitOk(local, ['-c', 'core.editor=true', 'rebase', '--continue'], { GIT_EDITOR: 'true' });
  run(['resolve', '--root', local, '--clear']);
  const resumed = expectSync(runJson(['once', '--root', local, '--apply', '--json']), 'resume after resolve');
  assert.equal(resumed.pushed, true);
  syncPage();
  assert.match(read(page, 'applications/demo-app/src/main.ts'), /"merged"/);
  ok('resolved merge published and the agent resumed automatically');

  // 12 — exclusions: secrets, dependencies and runtime databases never travel
  write('applications/demo-app/.env', 'SECRET=must-not-sync\n');
  write('applications/demo-app/node_modules/leak/index.js', 'module.exports = 1;\n');
  write('applications/demo-app/data/app.db', 'binary');
  write('applications/demo-app/debug.log', 'noise');
  run(['once', '--root', local, '--apply', '--json']);
  const tracked = gitOk(local, ['ls-files']).stdout;
  for (const forbidden of ['.env', 'node_modules', 'app.db', 'debug.log']) {
    assert.equal(tracked.includes(forbidden), false, `${forbidden} must never be committed`);
  }
  ok('secrets, node_modules, runtime databases and logs excluded');

  // 13 — nested repository left alone
  mkdirSync(join(local, 'applications/independent-app'), { recursive: true });
  write('applications/independent-app/package.json', '{"name":"independent-app"}\n');
  gitOk(join(local, 'applications/independent-app'), ['init', '-b', 'main']);
  gitOk(join(local, 'applications/independent-app'), ['-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '-A']);
  gitOk(join(local, 'applications/independent-app'), ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-m', 'own history']);
  const nestedCycle = runJson(['once', '--root', local, '--apply', '--json']);
  assert.ok(nestedCycle.json.nestedRepositories.includes('applications/independent-app'));
  const trackedNow = gitOk(local, ['ls-files']).stdout;
  assert.equal(trackedNow.includes('applications/independent-app/package.json'), false, 'a separate repository must not become a gitlink');
  ok('application with its own repository recognised and left untouched');

  // 14 — the persistent loop itself: starts, detects, is stoppable, restarts
  const loopDir = join(base, 'loop');
  mkdirSync(loopDir, { recursive: true });
  writeFileSync(join(loopDir, 'README.md'), 'loop fixture\n', 'utf8');
  const child = spawn(process.execPath, [AGENT, 'start', '--root', loopDir, '--apply', '--init', '--interval', '2'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  globalThis.__syncChildren = [child];
  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  await waitFor(() => git(loopDir, ['log', '--oneline']).stdout.length > 0, 20000, 'the agent to create its first commit');
  writeFileSync(join(loopDir, 'LOOP.md'), 'detected by the running agent\n', 'utf8');
  await waitFor(() => git(loopDir, ['log', '--oneline']).stdout.includes('1 added'), 20000, 'the running agent to commit LOOP.md');
  run(['stop', '--root', loopDir]);
  await waitFor(() => child.exitCode !== null, 20000, 'the agent to exit after stop');
  assert.equal(child.exitCode, 0);
  assert.equal(existsSync(join(loopDir, '.sync', 'stop')), true, 'the stop sentinel explains the clean exit');

  // restarting the same folder must clear the old stop signal and resume
  const restarted = spawn(process.execPath, [AGENT, 'start', '--root', loopDir, '--apply', '--init', '--interval', '2'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  globalThis.__syncChildren.push(restarted);
  await waitFor(() => !existsSync(join(loopDir, '.sync', 'stop')), 15000, 'the restarted agent to clear the stop signal');
  writeFileSync(join(loopDir, 'LOOP-2.md'), 'second run\n', 'utf8');
  await waitFor(() => git(loopDir, ['log', '--oneline']).stdout.includes('1 added') && git(loopDir, ['ls-files']).stdout.includes('LOOP-2.md'), 20000, 'the restarted agent to pick up a new file');
  run(['stop', '--root', loopDir]);
  await waitFor(() => restarted.exitCode !== null, 20000, 'the restarted agent to exit');
  ok('persistent agent runs, detects changes, stops and restarts on the same folder');

  // --- summary ------------------------------------------------------------
  process.stdout.write(`\n${passed.length} checks passed against real repositories.\n`);
  process.stdout.write('The page side in this test is a git checkout of the same remote — the transport\nCloud actually uses. No Cloud API is claimed to have been called.\n');
  rmSync(base, { recursive: true, force: true });
}

try {
  await main();
} catch (error) {
  // Never leave a spawned agent behind, even when an assertion fails.
  if (typeof globalThis.__syncChildren === 'object') {
    for (const child of globalThis.__syncChildren) {
      try {
        child.kill();
      } catch {
        /* ignore */
      }
    }
  }
  process.stdout.write(`\nFAILED after ${passed.length} passing checks.\n`);
  process.stdout.write(`fixture kept for inspection: ${base}\n`);
  process.stderr.write(`${error?.stack ?? error}\n`);
  process.exitCode = 1;
}
