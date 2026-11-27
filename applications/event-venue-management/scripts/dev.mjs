#!/usr/bin/env node
/**
 * ESSENZIAT development orchestrator.
 *
 * - finds a free backend port and a free frontend port (never hardcoded)
 * - prepares/migrates/seeds PostgreSQL on first run
 * - starts the API, waits for /api/health, then starts Vite pointed at that API
 * - prints the actual URLs and streams both logs, exiting cleanly on Ctrl+C
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findFreePort, waitForHttp } from './lib/ports.mjs';
import { ensureDatabase } from './ensure-db.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.join(root, 'backend');
const frontendDir = path.join(root, 'frontend');
const npm = 'npm';
const children = [];
let shuttingDown = false;

function log(message) {
  process.stdout.write(`${message}\n`);
}

function start(name, command, args, { cwd, env }) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  });
  children.push({ name, child });
  const pipe = (stream, target) => {
    stream.setEncoding('utf8');
    let buffer = '';
    stream.on('data', (chunk) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) target.write(`[${name}] ${line}\n`);
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    if (!shuttingDown) {
      log(`\n[${name}] exited with code ${code}. Shutting down the other process…`);
      shutdown(code ?? 1);
    }
  });
  return child;
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  log('\n[dev] Stopping services…');
  for (const { child } of children) {
    if (child.exitCode !== null) continue;
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(code), 800);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

async function main() {
  log('\n  ESSENZIAT  ·  Event & Venue Management OS');
  log('  ────────────────────────────────────────');

  const databaseReady = await ensureDatabase();
  if (!databaseReady) {
    log('[dev] Database is not ready. Fix the configuration above and run `npm run dev` again.');
    process.exit(1);
  }

  const backendPort = await findFreePort(4000);
  const frontendPort = await findFreePort(5173, { exclude: [backendPort] });
  const apiOrigin = `http://127.0.0.1:${backendPort}`;

  log(`[dev] API port:      ${backendPort}`);
  log(`[dev] Frontend port: ${frontendPort}`);
  log('[dev] Starting API…');

  start('api', npm, ['run', 'dev'], {
    cwd: backendDir,
    env: {
      PORT: String(backendPort),
      APP_ORIGINS: `http://localhost:${frontendPort},http://127.0.0.1:${frontendPort}`,
      LOG_RESET_LINKS: 'true',
    },
  });

  try {
    await waitForHttp(`${apiOrigin}/api/health`, { timeoutMs: 90_000 });
  } catch (error) {
    log(`[dev] The API did not become ready: ${error.message}`);
    log('[dev] Inspect the [api] output above for the underlying error.');
    shutdown(1);
    return;
  }
  log(`[dev] API ready at ${apiOrigin}/api`);

  start('web', npm, ['run', 'dev', '--', '--port', String(frontendPort), '--strictPort', '--host', '127.0.0.1'], {
    cwd: frontendDir,
    env: { ESSENZIAT_API_TARGET: apiOrigin },
  });

  try {
    await waitForHttp(`http://127.0.0.1:${frontendPort}/`, { timeoutMs: 90_000 });
  } catch (error) {
    log(`[dev] The frontend did not become ready: ${error.message}`);
    shutdown(1);
    return;
  }

  log('');
  log(`  Ready → http://localhost:${frontendPort}`);
  log(`  API   → ${apiOrigin}/api/health`);
  log('  Demo login (if seeded): demo@essenziat.dev / DemoPass1234');
  log('  Press Ctrl+C to stop both services.');
  log('');
}

main().catch((error) => {
  console.error('[dev] Unexpected failure:', error);
  shutdown(1);
});
