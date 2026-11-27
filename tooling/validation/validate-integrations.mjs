#!/usr/bin/env node
/**
 * Integration validation.
 *
 * The registry is only useful if it describes reality. This checks that:
 *  - every capability an application consumes resolves to a provider that
 *    declares, at minimum, an HTTP surface to serve it
 *  - every application that declares capabilities exposes an apiBasePath and a
 *    health path, so the gateway has something to route to
 *  - no application claims a live integration without a gateway-addressable API
 *
 * Usage: node validation/validate-integrations.mjs
 */
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(TOOLING_DIR, '..', '..')

const { parseRegistry, resolveProviders } = await import(
  pathToFileURL(join(ROOT, 'platform', 'integration', 'src', 'registry.ts')).href
)

const registry = parseRegistry(JSON.parse(readFileSync(join(ROOT, 'platform', 'integration', 'registry.json'), 'utf8')))
const problems = []
const byNamespace = new Map(registry.applications.map((app) => [app.namespace, app]))

for (const app of registry.applications) {
  if (app.capabilities.length > 0 && !app.apiBasePath) {
    problems.push(`${app.id} declares capabilities but no apiBasePath, so no provider could serve them`)
  }
  if (app.capabilities.length > 0 && !app.healthPath) {
    problems.push(`${app.id} declares capabilities but no healthPath, so the gateway cannot verify it`)
  }
  if (app.integrationStatus === 'live' && !existsSync(join(ROOT, app.workspace, 'package.json'))) {
    problems.push(`${app.id} claims a live integration but its workspace does not exist`)
  }

  for (const capability of app.consumes) {
    const provider = byNamespace.get(capability.split('.')[0] ?? '')
    if (!provider) {
      problems.push(`${app.id} consumes ${capability} with no provider`)
      continue
    }
    if (!provider.capabilities.includes(capability)) {
      problems.push(`${app.id} consumes ${capability} but ${provider.id} does not declare it in capabilities`)
    }
    if (!provider.apiBasePath) {
      problems.push(`${app.id} consumes ${capability} but ${provider.id} exposes no API`)
    }
  }

  try {
    const transitive = resolveProviders(registry, app.id)
    if (app.consumes.length > 0 && transitive.length === 0) {
      problems.push(`${app.id} consumes capabilities but resolves no providers`)
    }
  } catch (error) {
    problems.push(`${app.id}: ${error.message}`)
  }
}

const edgeCount = registry.applications.reduce((sum, app) => sum + app.consumes.length, 0)
console.log(`[integrations] ${registry.applications.length} applications, ${edgeCount} declared consume edges`)
console.log(`[integrations] status: ${JSON.stringify(registry.applications.reduce((acc, app) => ({ ...acc, [app.integrationStatus]: (acc[app.integrationStatus] ?? 0) + 1 }), {}))}`)
for (const problem of problems) console.log(`  ✗ ${problem}`)
console.log(problems.length ? `[integrations] ${problems.length} problem(s)` : '[integrations] OK — every consumed capability has a declared provider')
process.exit(problems.length ? 1 : 0)
