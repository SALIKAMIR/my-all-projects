#!/usr/bin/env node
/**
 * Validates platform/integration/registry.json with the real TypeScript validator
 * (run under tsx) and cross-checks every descriptor against the filesystem.
 */
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fileURLToPath } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(TOOLING_DIR, '..', '..')

const { parseRegistry, validateRegistry, resolveProviders, applicationsByEngine } = await import(
  pathToFileURL(join(ROOT, 'platform', 'integration', 'src', 'registry.ts')).href
)

const registryPath = join(ROOT, 'platform', 'integration', 'registry.json')
const raw = JSON.parse(readFileSync(registryPath, 'utf8'))

const errors = validateRegistry(raw)
if (errors.length) {
  console.log('[registry] schema errors:')
  for (const error of errors) console.log(`  ✗ ${error}`)
  process.exit(1)
}

const registry = parseRegistry(raw)
const filesystemProblems = []

for (const app of registry.applications) {
  const workspace = join(ROOT, app.workspace)
  if (!existsSync(workspace)) filesystemProblems.push(`${app.id}: workspace ${app.workspace} is missing`)
  if (!existsSync(join(workspace, 'package.json'))) filesystemProblems.push(`${app.id}: workspace has no package.json`)
  if (app.database.engine !== 'none' && app.database.ownedTables.length === 0) {
    filesystemProblems.push(`${app.id}: database engine is ${app.database.engine} but no owned tables are declared`)
  }
}

let cycles = 0
for (const app of registry.applications) {
  try {
    resolveProviders(registry, app.id)
  } catch (error) {
    cycles += 1
    filesystemProblems.push(`${app.id}: ${error.message}`)
  }
}

console.log(`[registry] ${registry.applications.length} applications, version ${registry.version}`)
console.log(`[registry] engines: ${JSON.stringify(applicationsByEngine(registry))}`)
for (const entry of filesystemProblems) console.log(`  ✗ ${entry}`)
if (cycles === 0) console.log('[registry] dependency graph is acyclic')
console.log(filesystemProblems.length ? `[registry] FAILED with ${filesystemProblems.length} problem(s)` : '[registry] OK')
process.exit(filesystemProblems.length ? 1 : 0)
