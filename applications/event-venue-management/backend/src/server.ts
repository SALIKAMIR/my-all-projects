import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './database/prisma.js';

async function main() {
  await prisma.$queryRaw`SELECT 1`;
  const app = createApp();

  const server = app.listen(env.port, () => {
    console.info(`[api] ESSENZIAT Event & Venue Management OS API listening on http://localhost:${env.port}`);
    console.info(`[api] environment: ${env.nodeEnv}`);
    console.info(`[api] allowed origins: ${env.appOrigins.join(', ')}`);
  });

  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`[api] Port ${env.port} is already in use. The dev orchestrator assigns a free port automatically.`);
    } else {
      console.error('[api] server error', error);
    }
    process.exit(1);
  });

  const shutdown = async (signal: string) => {
    console.info(`[api] ${signal} received — shutting down gracefully`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch(async (error) => {
  console.error('[api] Failed to start:', error instanceof Error ? error.message : error);
  console.error('[api] Check that PostgreSQL is running and DATABASE_URL is correct.');
  await prisma.$disconnect();
  process.exit(1);
});
