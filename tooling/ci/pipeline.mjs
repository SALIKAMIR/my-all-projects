#!/usr/bin/env node
/**
 * Local CI / release pipeline.
 *
 * One release record per run: commit, product list, per-step outcome and
 * duration. A step that is not declared by the application is reported as
 * `not-declared`; a step whose dependencies are missing is reported as
 * `skipped`, never as passing. Database scripts are never executed here:
 * `db:*` commands can reset or migrate a real database and are explicitly out
 * of scope for CI.
 *
 * Usage:
 *   node tooling/ci/pipeline.mjs --all
 *   node tooling/ci/pipeline.mjs --app shopping-web --install
 *   node tooling/ci/pipeline.mjs --all --install --with-tests
 *
 * Records: run/releases/<releaseId>.json (git-ignored runtime state)
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const REGISTRY = join(ROOT, 'platform', 'products', 'registry.json')
const RECORDS = join(ROOT, 'run', 'releases')

const argv = process.argv.slice(2)
const flag = (name) => argv.includes(`--${name}`)
/** Collects every value of a repeatable flag: --app a --app b. */
const values = (name) =>
  argv.reduce((found, arg, index) => (arg === `--${name}` && argv[index + 1] ? [...found, argv[index + 1]] : found), [])

if (!existsSync(REGISTRY)) {
  console.error('[ci] platform/products/registry.json is missing — run: node platform/products/build.mjs')
  process.exit(1)
}

const registry = JSON.parse(readFileSync(REGISTRY, 'utf8'))
const selectedIds = values('app')
const products = flag('all')
  ? registry.products
  : registry.products.filter((product) => selectedIds.includes(product.id))

if (products.length === 0) {
  console.error('[ci] select products with --all or --app <id>')
  console.error(`[ci] known products: ${registry.products.map((product) => product.id).join(', ')}`)
  process.exit(1)
}

const commit = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' })
const commitSha = commit.status === 0 ? commit.stdout.trim() : 'unknown'
const dirty = spawnSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' })
const dirtyTree = dirty.status === 0 && dirty.stdout.trim().length > 0

const run = (command, cwd) => {
  const started = Date.now()
  const result = spawnSync(command[0], command.slice(1), {
    cwd,
    encoding: 'utf8',
    shell: false,
    env: { ...process.env, CI: '1' },
  })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim()
  return {
    status: result.status === 0 ? 'passed' : 'failed',
    exitCode: result.status,
    durationMs: Date.now() - started,
    output: (output || result.error?.message || 'no output').split('\n').slice(-40).join('\n'),
    signal: result.signal ?? null,
  }
}

// On Windows, spawning npm.cmd with shell:false fails (EINVAL) and yields no output.
// Running npm's JS entry through this Node binary avoids shell quoting entirely.
const npmCli = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
const npm = process.platform === 'win32' && existsSync(npmCli) ? process.execPath : 'npm'
const steps = [
  { key: 'typecheck', args: ['run', 'typecheck'] },
  { key: 'build', args: ['run', 'build'] },
  { key: 'test', args: ['run', 'test'] },
]

const npmCommand = (args) => (npm === process.execPath ? [npm, npmCli, ...args] : [npm, ...args])

const results = []
let hardFailure = false

for (const product of products) {
  const cwd = join(ROOT, product.source.workspace)
  const outcome = { id: product.id, workspace: product.source.workspace, steps: {} }
  const installed = existsSync(join(cwd, 'node_modules'))

  if (flag('install')) {
    const installArgs = existsSync(join(cwd, 'package-lock.json'))
      ? ['ci', '--no-audit', '--no-fund']
      : ['install', '--no-package-lock', '--no-audit', '--no-fund']
    console.log(`[ci] ${product.id}: npm ${installArgs[0]}`)
    const install = run(npmCommand(installArgs), cwd)
    outcome.steps.install = install
    if (install.status === 'failed') {
      outcome.status = 'failed'
      results.push(outcome)
      hardFailure = true
      console.log(`[ci] ${product.id}: install FAILED`)
      continue
    }
  }

  for (const step of steps) {
    if (step.key === 'test' && !flag('with-tests')) {
      outcome.steps[step.key] = { status: 'not-run', reason: 'pass --with-tests to execute' }
      continue
    }
    const declared = product.commands[step.key]
    if (!declared) {
      outcome.steps[step.key] = { status: 'not-declared' }
      continue
    }
    if (!installed && !flag('install')) {
      outcome.steps[step.key] = { status: 'skipped', reason: 'dependencies not installed (use --install)' }
      continue
    }
    console.log(`[ci] ${product.id}: npm ${step.args.join(' ')}`)
    const result = run(npmCommand(step.args), cwd)
    outcome.steps[step.key] = result
    if (result.status === 'failed' && step.key !== 'test') hardFailure = true
  }

  const statuses = Object.values(outcome.steps).map((step) => step.status)
  outcome.status = statuses.includes('failed')
    ? 'failed'
    : statuses.every((status) => status === 'not-declared' || status === 'skipped' || status === 'not-run')
      ? 'not-verified'
      : 'passed'
  results.push(outcome)
  console.log(`[ci] ${product.id}: ${outcome.status.toUpperCase()}`)
}

const releaseId = `rel-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}-${randomBytes(3).toString('hex')}`
const record = {
  schemaVersion: 1,
  releaseId,
  commit: commitSha,
  dirtyTree,
  generatedAt: new Date().toISOString(),
  mode: { install: flag('install'), withTests: flag('with-tests') },
  products: results,
  summary: {
    total: results.length,
    passed: results.filter((result) => result.status === 'passed').length,
    failed: results.filter((result) => result.status === 'failed').length,
    notVerified: results.filter((result) => result.status === 'not-verified').length,
  },
}

mkdirSync(RECORDS, { recursive: true })
const recordPath = join(RECORDS, `${releaseId}.json`)
writeFileSync(recordPath, `${JSON.stringify(record, null, 2)}\n`)

console.log(`\n[ci] release ${releaseId} @ ${commitSha.slice(0, 10)}${dirtyTree ? ' (dirty tree)' : ''}`)
console.log(`[ci] ${record.summary.passed} passed · ${record.summary.failed} failed · ${record.summary.notVerified} not verified`)
console.log(`[ci] record: ${recordPath}`)
console.log('[ci] A build record is not a deployment: nothing here deploys or promotes an environment.')
process.exit(hardFailure ? 1 : 0)
