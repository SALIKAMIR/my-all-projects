#!/usr/bin/env node
/**
 * Runs every ecosystem validation in order and reports a single summary.
 * Each step is a separate process so one failure does not hide the others.
 *
 * Usage: node validation/validate-all.mjs
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))

const steps = [
  { name: 'imports', command: process.execPath, args: [join(TOOLING_DIR, 'validate-imports.mjs')] },
  { name: 'manifests', command: process.execPath, args: [join(TOOLING_DIR, 'validate-manifests.mjs')] },
  // Invoked through node with the CLI's JS entry so this works in PowerShell and bash alike.
  { name: 'registry', command: process.execPath, args: [join(TOOLING_DIR, '..', 'node_modules', 'tsx', 'dist', 'cli.mjs'), join(TOOLING_DIR, 'validate-registry.mjs')] },
  // Product manifests are the discovery source; generated artefacts must match them.
  { name: 'products', command: process.execPath, args: [join(TOOLING_DIR, '..', '..', 'platform', 'products', 'build.mjs'), '--check'] },
  { name: 'environment', command: process.execPath, args: [join(TOOLING_DIR, 'validate-env.mjs')] },
  {
    name: 'typecheck:shared',
    command: process.execPath,
    args: [join(TOOLING_DIR, '..', 'node_modules', 'typescript', 'bin', 'tsc'), '-p', join(TOOLING_DIR, '..', 'tsconfig.shared.json'), '--noEmit'],
  },
]

const results = []
for (const step of steps) {
  const result = spawnSync(step.command, step.args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', shell: false })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim()
  const ok = result.status === 0
  results.push({ name: step.name, ok, output })
  for (const line of output.split('\n')) console.log(`    ${line}`)
  console.log(`${ok ? '✓' : '✗'} ${step.name}\n`)
}

const failed = results.filter((result) => !result.ok)
console.log(`${results.length - failed.length}/${results.length} validation steps passed`)
if (failed.length) {
  console.log(`failed: ${failed.map((result) => result.name).join(', ')}`)
  process.exit(1)
}
