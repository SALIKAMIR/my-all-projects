import { initDb } from './client.js';
import { loadShowcase } from './showcase/load.js';

/**
 * CLI: npm run db:seed:showcase
 *
 * Loads (or completes) the six showcase projects. Safe to run repeatedly: every
 * insert is guarded by a natural key and nothing is deleted or overwritten.
 * The PGlite store is single-writer, so stop the API before running this.
 */
async function main() {
  await initDb();
  const result = await loadShowcase();
  console.log('[showcase] ───────────────────────────────────────────────');
  for (const project of result.projects) {
    console.log(
      `[showcase] ${project.code.padEnd(7)} ${project.name.padEnd(32)} drawings ${String(project.totalDrawings).padStart(3)} · ` +
        `BOQ ${String(project.boqItems).padStart(2)} · DPR ${project.dprs}`,
    );
  }
  console.log('[showcase] six-project workspace is ready');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('[showcase] failed:', error);
    process.exit(1);
  });
