/**
 * Prepares the development database:
 *  1. verifies PostgreSQL is reachable using DATABASE_URL from app/backend/.env
 *  2. generates the Prisma client
 *  3. pushes the schema and applies DB-level constraints when the schema changed
 *  4. seeds the demo workspace once (only when the organization does not exist)
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.join(root, 'app', 'backend');
const envPath = path.join(backendDir, '.env');
const markerPath = path.join(backendDir, '.db-ready');

function run(command, options = {}) {
  execSync(command, { cwd: backendDir, stdio: 'inherit', env: { ...process.env, ...options.env } });
}

function parseEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => {
        const index = line.indexOf('=');
        return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^"|"$/g, '')];
      }),
  );
}

function tcpCheck(host, port, timeout = 2500) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    socket.setTimeout(timeout);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(false));
  });
}

export async function ensureDatabase({ quiet = false } = {}) {
  const fileEnv = parseEnvFile(envPath);
  const merged = { ...fileEnv, ...process.env };
  if (!merged.DATABASE_URL) {
    console.error('\n[db] DATABASE_URL is not configured.');
    console.error('[db] Copy config/env.example to .env and set DATABASE_URL, then run npm run db:setup.\n');
    return false;
  }

  let url;
  try {
    url = new URL(merged.DATABASE_URL);
  } catch {
    console.error('[db] DATABASE_URL is not a valid PostgreSQL URL.');
    return false;
  }
  const host = url.hostname;
  const port = Number(url.port || 5432);
  const reachable = await tcpCheck(host, port);
  if (!reachable) {
    console.error(`\n[db] PostgreSQL is not reachable at ${host}:${port}.`);
    console.error('[db] Start your PostgreSQL server (or the provided Docker container) and retry:');
    console.error('     docker start essenziat-postgres');
    console.error('     docker run -d --name essenziat-postgres -e POSTGRES_USER=essenziat -e POSTGRES_PASSWORD=essenziat_dev_pw -e POSTGRES_DB=essenziat -p 55432:5432 postgres:16-alpine\n');
    return false;
  }

  const clientDir = path.join(root, 'node_modules', '.prisma', 'client');
  if (!fs.existsSync(clientDir)) {
    if (!quiet) console.info('[db] Generating Prisma client…');
    run('npx prisma generate');
  }

  const schemaPath = path.join(backendDir, 'prisma', 'schema.prisma');
  const schemaHash = crypto.createHash('sha1').update(fs.readFileSync(schemaPath)).digest('hex');
  const marker = fs.existsSync(markerPath) ? JSON.parse(fs.readFileSync(markerPath, 'utf8')) : null;

  if (!marker || marker.schemaHash !== schemaHash) {
    if (!quiet) console.info('[db] Applying schema, constraints and demo data…');
    run('npx prisma db push --skip-generate');
    run('npx tsx scripts/apply-constraints.ts');
    run('npx tsx ../database/prisma/seed.ts');
    fs.writeFileSync(markerPath, JSON.stringify({ schemaHash, updatedAt: new Date().toISOString() }, null, 2));
  }

  if (!quiet) console.info('[db] Database is ready.');
  return true;
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('ensure-db.mjs')) {
  const ok = await ensureDatabase();
  process.exit(ok ? 0 : 1);
}
