const WINDOW_MS = 15 * 60_000;
const LOCK_MS = 15 * 60_000;
const MAX_FAILURES = 5;

const attempts = new Map();

export function loginKey(req, username) {
  const address = req.ip || req.socket?.remoteAddress || 'unknown';
  return `${address}:${String(username || '').trim().toLowerCase()}`;
}

function prune(now) {
  for (const [key, state] of attempts) {
    if (state.lockedUntil <= now && state.firstFailure + WINDOW_MS <= now) attempts.delete(key);
  }
}

export function loginRetrySeconds(key) {
  const now = Date.now();
  prune(now);
  const state = attempts.get(key);
  if (!state || state.lockedUntil <= now) return 0;
  return Math.max(1, Math.ceil((state.lockedUntil - now) / 1000));
}

export function recordLoginFailure(key) {
  const now = Date.now();
  const state = attempts.get(key);
  if (!state || state.firstFailure + WINDOW_MS <= now) {
    attempts.set(key, { count: 1, firstFailure: now, lockedUntil: 0 });
    return;
  }
  state.count += 1;
  if (state.count >= MAX_FAILURES) state.lockedUntil = now + LOCK_MS;
}

export function clearLoginFailures(key) {
  attempts.delete(key);
}
