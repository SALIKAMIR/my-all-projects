#!/usr/bin/env node
/**
 * ESSENZIAT RESTAURANT OS
 * Root bootstrap helper for interactive PowerShell launch.
 * Detects Node/pnpm, runs install + migrations if needed, then starts the server+web dev
 * on dynamically-selected ports. This file is intentionally POSIX-friendly and also
 * runnable via Git Bash on Windows.
 */
'use strict';

const { execSync, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

function log(...args) {
  // eslint-disable-next-line no-console
  console.log('[esenziat]', ...args);
}

function fatal(...args) {
  // eslint-disable-next-line no-console
  console.error('[esenziat]', ...args);
  process.exitCode = 1;
}

function hasCommand(cmd) {
  try {
    execSync(`command -v ${cmd}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function nodeOk() {
  try {
    const v = process.version;
    if (!v.startsWith('v18') && !v.startsWith('v20') && !v.startsWith('v22') && !v.startsWith('v24')) {
      fatal(`Unsupported Node version: ${v}. Expected 18/20/22/24.`);
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

function detectPnpm() {
  if (hasCommand('pnpm')) return 'pnpm';
  return null;
}

function installDeps() {
  const pm = detectPnpm();
  if (!pm) {
    fatal('pnpm not found on PATH. Install pnpm (node -e "npm i -g pnpm@10") then rerun.');
    return false;
  }
  log(`Using package manager: ${pm}`);
  try {
    execSync(`${pm} install`, { stdio: 'inherit', cwd: process.cwd() });
    return true;
  } catch (err) {
    fatal('Dependency install failed.');
    return false;
  }
}

function runMigrations() {
  // Only run when explicitly opted in via env or when db is unreachable and user consents via flag.
  const env = process.env.ESENZIAT_AUTO_MIGRATE ?? process.env.ESENZIAT_RUN_MIGRATIONS;
  if (env !== '1' && env !== 'true') {
    log('Skipping DB migrations (set ESENZIAT_RUN_MIGRATIONS=1 to run).');
    return true;
  }
  try {
    execSync('pnpm db:migrate', { stdio: 'inherit', cwd: process.cwd() });
    return true;
  } catch (err) {
    fatal('DB migration failed.');
    return false;
  }
}

function startServer() {
  const cmd = process.env.ESENZIAT_START_CMD ?? 'pnpm dev:server';
  log(`Starting server: ${cmd}`);
  const child = spawn(cmd, [], {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env },
    cwd: process.cwd(),
  });
  child.on('error', (err) => fatal('Failed to start server:', err.message));
  child.on('exit', (code) => {
    if (code !== 0 && code !== undefined) {
      fatal(`Server exited with code ${code}`);
    }
  });
  return child;
}

function showHelp() {
  log(`
ESSENZIAT RESTAURANT OS — local development launcher

Usage:
  node scripts/dev.js              Start server (and, in future, web) with defaults
  node scripts/dev.js --install    Run pnpm install before starting
  node scripts/dev.js --migrate   Run DB migrations before starting
  node scripts/dev.js --help       Show this help

Environment variables:
  ESENZIAT_AUTO_MIGRATE=1         Auto-run DB migrations on startup
  ESENZIAT_RUN_MIGRATIONS=1       Same as above
  ESENZIAT_START_CMD=<cmd>        Override the server start command
  NODE_ENV=development|production

Notes:
  - Database: PostgreSQL required. Use pnpm db:start (when available), or install/start PG.
  - Ports are chosen dynamically by the server; the actual URL is printed at startup.
  - This launcher does not kill unrelated processes or use fixed ports.
`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    showHelp();
    return;
  }

  if (!nodeOk()) {
    return;
  }

  const doInstall = args.includes('--install') || args.includes('-i');
  const doMigrate = args.includes('--migrate') || args.includes('-m');

  if (doInstall) {
    if (!installDeps()) return;
  } else if (!hasCommand('pnpm') && !fs.existsSync(path.join(process.cwd(), 'node_modules'))) {
    fatal('No node_modules and no pnpm on PATH. Run with --install, or install pnpm first.');
    return;
  }

  if (doMigrate) {
    if (!runMigrations()) return;
  }

  startServer();
}

main();
