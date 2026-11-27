/**
 * Drops and recreates the schema of the database configured in DATABASE_URL.
 * Refuses to run when NODE_ENV=production. Intended for local development only.
 */
import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('[db] Refusing to reset a production database.');
    process.exit(1);
  }
  console.info('[db] Resetting the development schema…');
  execSync('npx prisma db push --force-reset --skip-generate', { stdio: 'inherit' });
  await prisma.$executeRawUnsafe('CREATE EXTENSION IF NOT EXISTS btree_gist');
  console.info('[db] Empty schema ready. Run `npm run db:seed` for demo data or start the app to register.');
}

main()
  .catch((error) => {
    console.error('[db] reset failed', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
