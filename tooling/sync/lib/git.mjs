import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function git(cwd, args, options = {}) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '1', ...(options.env ?? {}) },
    input: options.input,
  });
  return {
    ok: result.status === 0,
    code: result.status,
    // `git status --porcelain` encodes the index state in the first two columns and
    // often starts with a space; trimming would shift every path by one character.
    stdout: options.raw ? (result.stdout ?? '') : (result.stdout ?? '').trim(),
    stderr: (result.stderr ?? '').trim(),
    error: result.error ? String(result.error.message) : null,
  };
}

export function isRepo(cwd) {
  return git(cwd, ['rev-parse', '--is-inside-work-tree']).stdout === 'true';
}

export function initRepo(cwd) {
  const init = git(cwd, ['init', '-b', 'main']);
  if (!init.ok) return init;
  // A local identity is required to commit; set it only where it is missing so a
  // configured global identity always wins.
  if (!git(cwd, ['config', 'user.email']).stdout) {
    git(cwd, ['config', 'user.email', 'sync@essenziat.local']);
  }
  if (!git(cwd, ['config', 'user.name']).stdout) {
    git(cwd, ['config', 'user.name', 'ESSENZIAT Sync']);
  }
  return init;
}

export function branch(cwd) {
  const result = git(cwd, ['symbolic-ref', '--short', 'HEAD']);
  return result.ok ? result.stdout : null;
}

export function remoteUrl(cwd) {
  const result = git(cwd, ['remote', 'get-url', 'origin']);
  return result.ok ? result.stdout : null;
}

export function hasCommit(cwd) {
  return git(cwd, ['rev-parse', '--verify', 'HEAD']).ok;
}

export function upstreamExists(cwd) {
  return git(cwd, ['rev-parse', '--verify', '--quiet', '@{u}']).ok;
}

/** {ahead, behind} relative to the tracked upstream, or null when untracked. */
export function divergence(cwd) {
  if (!upstreamExists(cwd)) return null;
  const result = git(cwd, ['rev-list', '--left-right', '--count', '@{u}...HEAD']);
  if (!result.ok) return null;
  const [behind, ahead] = result.stdout.split(/\s+/).map((value) => Number(value));
  return { ahead, behind };
}

export function statusEntries(cwd) {
  const result = git(cwd, ['status', '--porcelain', '--untracked-files=all'], { raw: true });
  if (!result.ok) return [];
  return result.stdout
    .split('\n')
    .filter((line) => line.length > 3)
    .map((line) => ({ code: line.slice(0, 2), path: line.slice(3).replace(/\r$/, '') }))
    .filter((entry) => entry.path);
}

export function dirtyPaths(cwd) {
  return statusEntries(cwd).map((entry) => entry.path);
}

export function ignoredPaths(cwd, paths) {
  if (paths.length === 0) return new Set();
  const result = git(cwd, ['check-ignore', '--no-index', '--stdin'], {
    raw: true,
    input: `${paths.join('\n')}\n`,
  });
  // Exit code 1 simply means "nothing ignored"; the output is authoritative either way.
  return new Set(result.stdout.split('\n').map((line) => line.trim()).filter(Boolean));
}

export function stage(cwd, paths, chunkSize = 100) {
  for (let index = 0; index < paths.length; index += chunkSize) {
    const chunk = paths.slice(index, index + chunkSize);
    const result = git(cwd, ['add', '-A', '--', ...chunk]);
    if (!result.ok) return result;
  }
  return { ok: true, stdout: '', stderr: '' };
}

export function staged(cwd) {
  return !git(cwd, ['diff', '--cached', '--quiet']).ok;
}

/** What is actually staged, so a commit message describes the real change. */
export function stagedStats(cwd) {
  const result = git(cwd, ['diff', '--cached', '--name-status', '--no-renames'], { raw: true });
  const stats = { added: 0, modified: 0, removed: 0 };
  for (const line of result.stdout.split('\n').filter(Boolean)) {
    if (line[0] === 'A') stats.added += 1;
    else if (line[0] === 'D') stats.removed += 1;
    else stats.modified += 1;
  }
  return stats;
}

export function commit(cwd, message) {
  return git(cwd, ['commit', '-m', message, '--no-verify']);
}

export function fetch(cwd) {
  return git(cwd, ['fetch', '--prune', 'origin']);
}

export function rebaseInProgress(cwd) {
  return existsSync(join(cwd, '.git', 'rebase-merge')) || existsSync(join(cwd, '.git', 'rebase-apply'));
}

export function abortRebase(cwd) {
  return git(cwd, ['rebase', '--abort']);
}

export function unmergedPaths(cwd) {
  const result = git(cwd, ['diff', '--name-only', '--diff-filter=U']);
  if (!result.ok) return [];
  return result.stdout.split('\n').map((line) => line.trim()).filter(Boolean);
}

export function rebaseOnto(cwd, upstream) {
  const result = git(cwd, ['rebase', upstream]);
  if (result.ok) return { ok: true, conflicts: [] };
  const conflicts = unmergedPaths(cwd);
  return { ok: false, conflicts, stderr: result.stderr || result.stdout };
}

export function push(cwd) {
  const current = branch(cwd);
  if (!current) return { ok: false, stderr: 'no current branch' };
  return git(cwd, ['push', '-u', 'origin', current]);
}

export function logCount(cwd) {
  const result = git(cwd, ['rev-list', '--count', 'HEAD']);
  return result.ok ? Number(result.stdout) : 0;
}

export function showFile(cwd, ref) {
  const result = git(cwd, ['show', ref]);
  return result.ok ? result.stdout : null;
}
