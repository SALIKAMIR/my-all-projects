import { readdirSync, statSync, lstatSync, readFileSync, existsSync } from 'node:fs';
import { join, sep, relative } from 'node:path';

/** Directories that never carry source and are never synchronised. */
export const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.output',
  '.turbo',
  '.parcel-cache',
  '.cache',
  '.wrangler',
  '.postgres',
  '.data',
  'run',
  'export',
  '.sync',
  '.freebuff',
  'coverage',
  '.idea',
  '.vscode-test',
  'tmp',
  '.temp',
]);

/** Files that must stay on the machine: secrets, live databases, generated junk. */
export const EXCLUSIONS = {
  secrets: [/(^|\/)\.env(\.|$)/i, /(^|\/)\.dev\.vars$/i, /(^|\/)\.envrc$/i, /\.(pem|key|p12|pfx)$/i],
  runtimeDatabase: [/\.db$/i, /\.db-wal$/i, /\.db-shm$/i, /\.sqlite$/i, /\.sqlite3$/i, /(^|\/)data-store\.json$/i],
  generated: [/\.log$/i, /\.tsbuildinfo$/i, /(^|\/)inventory\.json$/i],
};

export function toPosix(value) {
  return value.split(sep).join('/');
}

export function exclusionReason(relPosix) {
  for (const [category, patterns] of Object.entries(EXCLUSIONS)) {
    if (patterns.some((pattern) => pattern.test(relPosix))) return category;
  }
  return null;
}

export function isIgnored(relPosix) {
  if (!relPosix) return false;
  if (relPosix.split('/').some((segment) => SKIP_DIRS.has(segment))) return true;
  return exclusionReason(relPosix) !== null;
}

/**
 * Snapshot every synchronisable file: relative posix path -> {size, mtimeMs}.
 * Polling beats a watcher here: it survives restarts, misses nothing that happened
 * while the agent was down, and treats rename as remove+add without special cases.
 */
export function scan(root) {
  const files = new Map();
  const walk = (dir, prefix) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walk(join(dir, entry.name), rel);
        continue;
      }
      if (!entry.isFile()) continue;
      if (isIgnored(rel)) continue;
      let info;
      try {
        info = statSync(join(dir, entry.name));
      } catch {
        continue;
      }
      files.set(rel, { size: info.size, mtimeMs: Math.round(info.mtimeMs) });
    }
  };
  walk(root, '');
  return files;
}

export function diffSnapshots(previous, next) {
  const added = [];
  const modified = [];
  const removed = [];
  for (const [rel, info] of next) {
    const before = previous.get(rel);
    if (!before) added.push(rel);
    else if (before.size !== info.size || before.mtimeMs !== info.mtimeMs) modified.push(rel);
  }
  for (const rel of previous.keys()) if (!next.has(rel)) removed.push(rel);
  return { added: added.sort(), modified: modified.sort(), removed: removed.sort() };
}

export function eventCount(events) {
  return events.added.length + events.modified.length + events.removed.length;
}

/** Directories below the root that carry their own .git. */
export function findNestedRepos(root) {
  const repos = [];
  const walk = (dir, prefix, depth) => {
    if (depth > 4) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      if (SKIP_DIRS.has(entry.name)) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const abs = join(dir, entry.name);
      if (existsSync(join(abs, '.git'))) {
        repos.push(rel);
        continue;
      }
      walk(abs, rel, depth + 1);
    }
  };
  walk(root, '', 0);
  return repos;
}

export function insideAny(relPosix, prefixes) {
  return prefixes.some((prefix) => relPosix === prefix || relPosix.startsWith(`${prefix}/`));
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** shared package directory -> package name, from the real manifests. */
function sharedPackageNames(root) {
  const names = new Map();
  const base = join(root, 'shared', 'packages');
  if (!existsSync(base)) return names;
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifest = readJson(join(base, entry.name, 'package.json'));
    if (manifest?.name) names.set(manifest.name, `shared/packages/${entry.name}`);
  }
  const ui = readJson(join(root, 'shared', 'ui', 'package.json'));
  if (ui?.name) names.set(ui.name, 'shared/ui');
  return names;
}

/** Which applications import a shared package, from each app's own manifest. */
export function sharedImpact(root, changedPaths) {
  const touched = new Set();
  for (const rel of changedPaths) {
    if (rel.startsWith('shared/')) {
      const parts = rel.split('/');
      touched.add(parts.length > 2 ? `${parts[0]}/${parts[1]}/${parts[2]}` : rel);
    } else if (rel.startsWith('platform/')) {
      touched.add('platform');
    }
  }
  if (touched.size === 0) return { sharedChanges: [], affectedApplications: [] };

  const names = sharedPackageNames(root);
  const appsDir = join(root, 'applications');
  const affected = new Map();
  if (existsSync(appsDir)) {
    for (const app of readdirSync(appsDir, { withFileTypes: true })) {
      if (!app.isDirectory()) continue;
      const manifest = readJson(join(appsDir, app.name, 'package.json'));
      if (!manifest) continue;
      const declared = { ...(manifest.dependencies ?? {}), ...(manifest.devDependencies ?? {}) };
      for (const name of Object.keys(declared)) {
        const dir = names.get(name);
        if (dir && touched.has(dir)) {
          if (!affected.has(app.name)) affected.set(app.name, []);
          affected.get(app.name).push(name);
        }
      }
    }
  }
  return {
    sharedChanges: [...touched].sort(),
    affectedApplications: [...affected.entries()]
      .map(([app, packages]) => ({ id: app, packages: packages.sort() }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}

export function loadProjects(root) {
  const file = join(root, 'sync', 'projects.json');
  if (!existsSync(file)) return null;
  return readJson(file);
}

export function relativeToRoot(root, abs) {
  return toPosix(relative(root, abs));
}
