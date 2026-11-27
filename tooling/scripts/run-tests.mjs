#!/usr/bin/env node
/**
 * Test execution across every application, using each application's own test
 * script. Applications without installed dependencies are reported as skipped.
 *
 * Usage: node scripts/run-tests.mjs [--app <id>]
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(TOOLING_DIR, '..', '..')
const APPS = join(ROOT, 'applications')

const args = process.argv.slice(2)
const appFilter = args.includes('--app') ? args[args.indexOf('--app') + 1] : null

const apps = readdirSync(APPS)
  .filter((entry) => existsSync(join(APPS, entry, 'package.json')))
  .filter((entry) => !appFilter || entry === appFilter)
  .sort()

const results = []

for (const app of apps) {
  const dir = join(APPS, app)
  const scripts = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).scripts ?? {}
  if (!scripts.test) {
    results.push({ app, status: 'no-tests', detail: 'no test script declared' })
    continue
  }
  if (!existsSync(join(dir, 'node_modules'))) {
    results.push({ app, status: 'skipped', detail: 'dependencies not installed; test script not executed' })
    continue
  }
  const result = spawnSync('npm', ['run', 'test'], {
    cwd: dir,
    shell: process.platform === 'win32',
    encoding: 'utf8',
    timeout: 600_000,
  })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim().split('\n').filter(Boolean)
  results.push({
    app,
    status: result.status === 0 ? 'passed' : 'failed',
    detail: result.status === 0 ? 'test script exited 0' : output.slice(-4).join(' | '),
  })
}

for (const result of results) {
  const mark = result.status === 'passed' ? '✓' : result.status === 'skipped' ? '·' : '✗'
  console.log(`${mark} ${result.app.padEnd(26)} ${result.status.padEnd(10)} ${result.detail}`)
}
const failed = results.filter((result) => result.status === 'failed').length
console.log(`\npassed: ${results.filter((r) => r.status === 'passed').length} · failed: ${failed} · skipped: ${results.filter((r) => r.status === 'skipped').length}`)
process.exit(failed ? 1 : 0)
