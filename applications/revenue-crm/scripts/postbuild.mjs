// scripts/postbuild.mjs
// Postbuild verification & asset prep if needed
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const distPath = resolve(process.cwd(), 'dist');
if (existsSync(distPath)) {
  console.log('✓ Postbuild check: dist directory verified successfully.');
} else {
  console.warn('⚠ Postbuild check: dist directory not found.');
}
