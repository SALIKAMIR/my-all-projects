import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const MAX_HISTORY = 200;

export function syncDir(root) {
  return join(root, '.sync');
}

function stateFile(root) {
  return join(syncDir(root), 'state.json');
}

function logFile(root) {
  return join(syncDir(root), 'sync.log');
}

export function ensureSyncDir(root) {
  const dir = syncDir(root);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

export function emptyState() {
  return {
    schemaVersion: 1,
    updatedAt: null,
    lastSyncAt: null,
    lastSyncOk: null,
    snapshot: {},
    pending: { added: [], modified: [], removed: [] },
    failures: [],
    conflicts: [],
    pendingPush: false,
    history: [],
  };
}

export function loadState(root) {
  const file = stateFile(root);
  if (!existsSync(file)) return emptyState();
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    return { ...emptyState(), ...parsed };
  } catch {
    // Corrupt journal must not stop the agent or discard the repository:
    // the previous file is renamed aside so it can be inspected.
    try {
      renameSync(file, `${file}.corrupt-${Date.now()}`);
    } catch {
      /* ignore */
    }
    return emptyState();
  }
}

/** Atomic write: a crash mid-write leaves the previous journal intact. */
export function saveState(root, state) {
  ensureSyncDir(root);
  const file = stateFile(root);
  const temporary = `${file}.${process.pid}.tmp`;
  state.updatedAt = new Date().toISOString();
  writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  renameSync(temporary, file);
}

export function appendLog(root, message) {
  ensureSyncDir(root);
  const line = `${new Date().toISOString()} ${message}\n`;
  try {
    appendFileSync(logFile(root), line, 'utf8');
  } catch {
    /* logging must never break synchronisation */
  }
}

export function pushHistory(state, event, detail) {
  state.history.push({ at: new Date().toISOString(), event, detail: detail ?? null });
  if (state.history.length > MAX_HISTORY) state.history = state.history.slice(-MAX_HISTORY);
}

export function recordFailure(state, stage, message) {
  state.failures.push({ at: new Date().toISOString(), stage, message: String(message).slice(0, 800) });
  if (state.failures.length > 50) state.failures = state.failures.slice(-50);
  state.lastSyncOk = false;
}

export function clearFailures(state) {
  state.failures = [];
}

export function stopSignal(root) {
  return join(syncDir(root), 'stop');
}

export function requestStop(root) {
  ensureSyncDir(root);
  writeFileSync(stopSignal(root), new Date().toISOString(), 'utf8');
}

export function clearStop(root) {
  const file = stopSignal(root);
  if (existsSync(file)) {
    try {
      rmSync(file);
    } catch {
      /* ignore */
    }
  }
}
