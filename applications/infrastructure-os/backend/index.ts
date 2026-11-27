import { createApp } from './app.js';
import { env } from './config/env.js';
import { dbEngine, initDb } from './db/client.js';
import { migrationStatus, runMigrations } from './db/migrate.js';
import { startAutomationScheduler, stopAutomationScheduler } from './modules/automation/scheduler.js';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

async function bootstrap() {
  const isLoopback = LOOPBACK_HOSTS.has(env.host);
  if (!isLoopback && !env.allowPublicHost) {
    console.error(
      `[essenziat] Refusing to bind to "${env.host}". This application has no sign-in and must stay on localhost.\n` +
        '[essenziat] Use HOST=127.0.0.1, or set ALLOW_PUBLIC_EXPOSURE=true only if you accept that anyone who can reach the port has full access.',
    );
    process.exit(1);
  }

  await initDb();
  const applied = await runMigrations();
  const status = await migrationStatus();

  const app = createApp();
  startAutomationScheduler();
  const server = app.listen(env.port, env.host, () => {
    console.log('[essenziat] ───────────────────────────────────────────────');
    console.log(`[essenziat] API           http://${env.host}:${env.port}/api`);
    console.log(`[essenziat] Database      ${dbEngine()}`);
    console.log(`[essenziat] Migrations    ${applied.length} applied this start, ${status.pending.length} pending`);
    console.log(`[essenziat] Access        local, login-free workspace (roles are a preview, not security)`);
    if (!isLoopback) {
      console.warn(`[essenziat] WARNING     bound to ${env.host}: anyone who can reach this port has full access`);
    }
    console.log(`[essenziat] AI provider   ${env.ai.provider} (${env.ai.apiKey ? 'key configured' : 'not configured'})`);
    console.log('[essenziat] ───────────────────────────────────────────────');
  });

  const shutdown = (signal: string) => {
    console.log(`[essenziat] ${signal} received, shutting down`);
    stopAutomationScheduler();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 8000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  console.error('[essenziat] Failed to start:', error);
  process.exit(1);
});
