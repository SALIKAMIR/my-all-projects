#!/usr/bin/env node
/**
 * ESSENZIAT RESTAURANT OS
 * Local development PostgreSQL launcher.
 *
 * Reserves a free TCP port from the OS (so nothing is hard-coded and nothing collides),
 * starts the instance this launcher owns, and publishes the port to the marker file the
 * application reads. It only ever stops the instance it started.
 */
'use strict';

const fs = require('fs');
const net = require('net');
const path = require('path');
const util = require('util');
const { execFileSync } = require('child_process');

const RUN_DIR = process.env.ESENZIAT_RUN_DIR ?? path.join(process.cwd(), 'run');
const PG_BIN_DIR = process.env.PG_BIN_DIR;
const PG_DATA_DIR = process.env.ESENZIAT_PG_DATA_DIR ?? path.join(
  process.env.USERPROFILE ?? process.env.HOME ?? '/tmp',
  '.esenziat',
  'pg-data',
);
const PG_PORT_MARKER = process.env.ESENZIAT_DB_PORT_MARKER ?? path.join(RUN_DIR, 'pg-port.txt');
const PG_LOG = process.env.ESENZIAT_PG_LOG ?? path.join(RUN_DIR, 'pg.log');
const PG_LOG_MIN_LEVEL = process.env.ESENZIAT_PG_LOG_MIN_LEVEL ?? 'info';
const PG_USER = process.env.PGUSER ?? 'postgres';
const PG_PASSWORD = process.env.PGPASSWORD ?? 'esenziat_dev_pwd';
const PG_DATABASE = process.env.PGDATABASE ?? 'esenziat';
const PG_HOST = 'localhost';

function log(...args) {
  // eslint-disable-next-line no-console
  console.log('[esenziat-pg]', util.format(...args));
}

function getPgBin(name) {
  const executable = process.platform === 'win32' ? `${name}.exe` : name;
  const dirs = [PG_BIN_DIR, process.env.PG_INSTALL_DIR].filter(Boolean);
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    for (const major of [18, 17, 16, 15]) {
      dirs.push(`${localAppData}\Programs\PostgreSQL\${major}\bin`);
    }
  }
  dirs.push('/usr/bin', '/usr/local/bin');

  for (const dir of dirs) {
    const candidate = path.join(dir, executable);
    if (fs.existsSync(candidate)) return candidate;
  }
  return executable;
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => (port ? resolve(port) : reject(new Error('no free TCP port'))));
    });
  });
}

function initDataDir() {
  fs.mkdirSync(PG_DATA_DIR, { recursive: true });
  if (fs.existsSync(path.join(PG_DATA_DIR, 'PG_VERSION'))) {
    log('Using existing data directory: %s', PG_DATA_DIR);
    return;
  }
  log('Initializing data directory: %s', PG_DATA_DIR);
  execFileSync(
    getPgBin('initdb'),
    ['-D', PG_DATA_DIR, '--locale=C', '--encoding=UTF8', '--auth=trust', `--username=${PG_USER}`],
    { stdio: 'inherit', env: { ...process.env, LC_ALL: 'C', LANG: 'C' } },
  );
}

function writeConfig(port) {
  fs.writeFileSync(
    path.join(PG_DATA_DIR, 'postgresql.conf'),
    [
      '# ESSENZIAT local dev settings (rewritten on every start)',
      `listen_addresses = '${PG_HOST}'`,
      `port = ${port}`,
      'max_connections = 20',
      'logging_collector = on',
      "log_directory = 'log'",
      "log_filename = 'postgresql-%Y-%m-%d_%H%M%S.log'",
      `log_min_messages = '${PG_LOG_MIN_LEVEL}'`,
      "unix_socket_directories = ''",
      '',
    ].join('\n'),
  );
  log('Wrote postgresql.conf for port %d.', port);
}

function pgCtl(args) {
  return execFileSync(getPgBin('pg_ctl'), args, { stdio: 'ignore', timeout: 90_000 });
}

function waitForPort(port, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;

    const attempt = () => {
      if (Date.now() > deadline) {
        reject(new Error(`PostgreSQL did not accept connections on ${PG_HOST}:${port}`));
        return;
      }
      const socket = net.connect({ host: PG_HOST, port });
      const retry = () => {
        socket.destroy();
        setTimeout(attempt, 250);
      };
      socket.setTimeout(2000, retry);
      socket.once('error', retry);
      socket.once('connect', () => {
        socket.end();
        resolve();
      });
    };

    attempt();
  });
}

async function main() {
  fs.mkdirSync(RUN_DIR, { recursive: true });

  const port = await findFreePort();
  initDataDir();
  writeConfig(port);

  try {
    // pg_ctl reads $PGDATA/postgresql.conf by default, so the port needs no extra flags.
    pgCtl(['start', '-D', PG_DATA_DIR, '-l', PG_LOG, '-w', '-t', '60']);
    await waitForPort(port);
  } catch (err) {
    throw new Error(`could not start PostgreSQL: ${err && err.message}`);
  }

  fs.writeFileSync(PG_PORT_MARKER, `${port}\n`);
  log('PostgreSQL is ready on %s:%d (database %s).', PG_HOST, port, PG_DATABASE);
  log('Connection URL: postgres://%s:****@%s:%d/%s', PG_USER, PG_HOST, port, PG_DATABASE);
  log('Port marker: %s', PG_PORT_MARKER);
  log('Press Ctrl+C to stop.');

  // Stay in the foreground until a signal arrives.
  await new Promise(() => {});
}

function shutdown() {
  try {
    pgCtl(['stop', '-D', PG_DATA_DIR, '-m', 'fast', '-w', '-t', '20']);
    log('PostgreSQL stopped.');
  } catch (err) {
    log('Could not stop PostgreSQL cleanly: %s', err && err.message);
  }
  try {
    fs.unlinkSync(PG_PORT_MARKER);
  } catch {
    // marker already gone
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[esenziat-pg] startup failed:', err && err.message);
  process.exit(1);
});
