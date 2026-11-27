#!/usr/bin/env node
/**
 * Validates every package manifest, tsconfig and JSONC config after the move:
 * JSON syntax, workspace directories, unique package names and local file:
 * dependency targets.
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, resolve, relative, extname } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(TOOLING_DIR, '..', '..')

const SKIP_DIRS = new Set([
  'node_modules', 'dist', 'build', 'coverage', '.git', '.wrangler', '.freebuff',
  '.postgres', 'run', 'data', '.data', 'test-results', 'logs', 'export',
])

function walk(dir, files = []) {
  if (!existsSync(dir)) return files
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue
    const full = join(dir, entry)
    const info = statSync(full)
    if (info.isDirectory()) walk(full, files)
    else files.push(full)
  }
  return files
}

/** Minimal JSONC support: comments + trailing commas. */
function parseJsonc(text) {
  let output = ''
  let inString = false
  let inLineComment = false
  let inBlockComment = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    const next = text[index + 1]

    if (inLineComment) {
      if (char === '\n') {
        inLineComment = false
        output += char
      }
      continue
    }
    if (inBlockComment) {
      if (char === '*' && next === '/') {
        inBlockComment = false
        index += 1
      }
      continue
    }
    if (inString) {
      output += char
      if (char === '\\') {
        output += next ?? ''
        index += 1
      } else if (char === '"') {
        inString = false
      }
      continue
    }
    if (char === '"') {
      inString = true
      output += char
      continue
    }
    if (char === '/' && next === '/') {
      inLineComment = true
      index += 1
      continue
    }
    if (char === '/' && next === '*') {
      inBlockComment = true
      index += 1
      continue
    }
    output += char
  }

  return JSON.parse(output.replace(/,(\s*[}\]])/g, '$1'))
}

const PROBLEMS = []
function problem(file, message) {
  PROBLEMS.push({ file: relative(ROOT, file), message })
}

const manifests = walk(ROOT).filter((file) => {
  const name = file.split(/[\\/]/).pop()
  return name === 'package.json' || name === 'tsconfig.json' || name === 'tsconfig.base.json'
    || name === 'wrangler.jsonc' || name === 'deploy.json' || name === 'tsconfig.shared.json'
})

const packageNames = new Map()
const sharedMarketing = new Set()
let checked = 0

for (const file of manifests) {
  checked += 1
  let data
  try {
    data = parseJsonc(readFileSync(file, 'utf8'))
  } catch (error) {
    problem(file, `invalid JSON: ${error.message}`)
    continue
  }

  const name = file.split(/[\\/]/).pop()
  if (name !== 'package.json') continue

  if (data.name) {
    const previous = packageNames.get(data.name)
    if (previous) problem(file, `duplicate package name "${data.name}" (also ${relative(ROOT, previous)})`)
    else packageNames.set(data.name, file)
  } else {
    problem(file, 'package.json has no name')
  }

  const dir = dirname(file)
  for (const workspace of data.workspaces ?? []) {
    if (workspace.includes('*')) continue
    if (!existsSync(join(dir, workspace))) {
      problem(file, `workspace "${workspace}" does not exist`)
    }
  }

  for (const [dependency, version] of Object.entries({ ...(data.dependencies ?? {}), ...(data.devDependencies ?? {}) })) {
    if (typeof version === 'string' && version.startsWith('file:')) {
      const target = resolve(dir, version.slice('file:'.length))
      if (!existsSync(join(target, 'package.json'))) {
        problem(file, `local dependency ${dependency} → ${version} does not resolve`)
      }
    }
    if (dependency.startsWith('@essenziat/') && !version.startsWith('file:')) {
      const sharedDir = join(ROOT, 'shared', 'packages', dependency.slice('@essenziat/'.length))
      if (!existsSync(join(sharedDir, 'package.json'))) {
        sharedMarketing.add(`${relative(ROOT, file)} → ${dependency}`)
      }
    }
  }
}

console.log(`[manifests] ${checked} manifest/config files parsed`)
for (const entry of PROBLEMS) console.log(`  ✗ ${entry.file}: ${entry.message}`)
if (sharedMarketing.size) {
  console.log('[manifests] note: @essenziat/* dependencies without a file: reference:')
  for (const entry of sharedMarketing) console.log(`  · ${entry}`)
}
console.log(PROBLEMS.length ? `[manifests] FAILED with ${PROBLEMS.length} problem(s)` : '[manifests] OK')
process.exit(PROBLEMS.length ? 1 : 0)
