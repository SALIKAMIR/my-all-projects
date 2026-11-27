/**
 * Application registry loader.
 *
 * The registry file is the single source of truth for application identity,
 * ownership and integration capabilities. Nothing in an application hardcodes
 * another application's URL: it is resolved here at runtime.
 */

export type IntegrationStatus = 'live' | 'partial' | 'local-only'
export type RuntimeKind = 'cloudflare-worker' | 'node-express' | 'vite-spa' | 'node-worker'
export type DatabaseEngine = 'postgresql' | 'pglite' | 'sqlite' | 'cloudflare-d1' | 'json-file' | 'none'

export interface ApplicationAuth {
  mode:
    | 'freebuff-oidc'
    | 'session-cookie'
    | 'bearer-jwt'
    | 'bearer-session'
    | 'none-public-forms'
    | 'none-storefront'
  requiresOrganization: boolean
}

export interface ApplicationDatabase {
  /** Logical database namespace. Each application owns exactly one scope. */
  scope: string
  engine: DatabaseEngine
  fallbackEngine?: DatabaseEngine
  postgresCompatible?: boolean
  binding: string | null
  ownedTables: string[]
}

export interface ApplicationDescriptor {
  id: string
  /** Short capability namespace used as the prefix of consume/publish strings. */
  namespace: string
  name: string
  version: string
  workspace: string
  apiBasePath: string | null
  healthPath: string | null
  runtime: RuntimeKind
  auth: ApplicationAuth
  database: ApplicationDatabase
  capabilities: string[]
  consumes: string[]
  publishes: string[]
  integrationStatus: IntegrationStatus
  notes?: string
}

export interface SharedServiceRef {
  id: string
  path: string
}

export interface ApplicationRegistry {
  version: number
  generatedFor: string
  sharedServices: Record<string, SharedServiceRef>
  applications: ApplicationDescriptor[]
}

export class RegistryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RegistryError'
  }
}

const RUNTIMES: readonly RuntimeKind[] = ['cloudflare-worker', 'node-express', 'vite-spa', 'node-worker']
const ENGINES: readonly DatabaseEngine[] = [
  'postgresql',
  'pglite',
  'sqlite',
  'cloudflare-d1',
  'json-file',
  'none',
]
const STATUSES: readonly IntegrationStatus[] = ['live', 'partial', 'local-only']

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string')
}

/** Structural validation. Returns every problem instead of throwing on the first. */
export function validateRegistry(input: unknown): string[] {
  const errors: string[] = []

  if (!input || typeof input !== 'object') return ['registry must be an object']
  const registry = input as Partial<ApplicationRegistry>

  if (typeof registry.version !== 'number') errors.push('version must be a number')
  if (!registry.sharedServices || typeof registry.sharedServices !== 'object') {
    errors.push('sharedServices must be an object')
  }
  if (!Array.isArray(registry.applications) || registry.applications.length === 0) {
    return [...errors, 'applications must be a non-empty array']
  }

  const seenIds = new Set<string>()
  const namespaces = new Set<string>()
  const tableOwners = new Map<string, string>()
  const scopes = new Map<string, string>()

  for (const [index, raw] of registry.applications.entries()) {
    const app = raw as Partial<ApplicationDescriptor>
    const label = `applications[${index}]`

    if (!app.id) errors.push(`${label}.id is required`)
    else if (seenIds.has(app.id)) errors.push(`${label}.id duplicates ${app.id}`)
    else seenIds.add(app.id)

    if (!app.namespace) errors.push(`${label}.namespace is required`)
    else if (namespaces.has(app.namespace)) errors.push(`${label}.namespace duplicates ${app.namespace}`)
    else namespaces.add(app.namespace)

    if (!app.name) errors.push(`${label}.name is required`)
    if (!app.version) errors.push(`${label}.version is required`)
    if (!app.workspace?.startsWith('applications/')) errors.push(`${label}.workspace must live under applications/`)
    if (app.runtime && !RUNTIMES.includes(app.runtime)) errors.push(`${label}.runtime is invalid`)
    if (app.integrationStatus && !STATUSES.includes(app.integrationStatus)) {
      errors.push(`${label}.integrationStatus is invalid`)
    }
    if (!app.auth?.mode) errors.push(`${label}.auth.mode is required`)
    if (!app.database?.engine || !ENGINES.includes(app.database.engine)) {
      errors.push(`${label}.database.engine is invalid`)
    }
    if (app.database?.fallbackEngine && !ENGINES.includes(app.database.fallbackEngine)) {
      errors.push(`${label}.database.fallbackEngine is invalid`)
    }
    if (!isStringArray(app.database?.ownedTables)) errors.push(`${label}.database.ownedTables must be string[]`)
    if (!app.database?.scope) errors.push(`${label}.database.scope is required`)
    else if (app.database.scope !== app.id) {
      errors.push(`${label}.database.scope must equal the application id; applications never share a database scope`)
    } else scopes.set(app.database.scope, app.id ?? '')
    if (!isStringArray(app.capabilities)) errors.push(`${label}.capabilities must be string[]`)
    if (!isStringArray(app.consumes)) errors.push(`${label}.consumes must be string[]`)
    if (!isStringArray(app.publishes)) errors.push(`${label}.publishes must be string[]`)

    if (app.apiBasePath && !app.apiBasePath.startsWith('/')) {
      errors.push(`${label}.apiBasePath must start with /`)
    }
    if (app.healthPath && !app.healthPath.startsWith('/')) {
      errors.push(`${label}.healthPath must start with /`)
    }

    // Table names are unique per database scope, not globally: two applications may
    // legitimately own an `invoices` table in their own isolated database.
    for (const table of app.database?.ownedTables ?? []) {
      const key = `${app.database?.scope ?? app.id}.${table}`
      const owner = tableOwners.get(key)
      if (owner && owner !== app.id) {
        errors.push(`table ${table} is declared twice in scope ${app.database?.scope}`)
      } else tableOwners.set(key, app.id ?? 'unknown')
    }
  }

  const namespaceOwners = new Map<string, string>()
  for (const app of registry.applications as ApplicationDescriptor[]) {
    if (app.namespace && app.id) namespaceOwners.set(app.namespace, app.id)
  }

  for (const app of registry.applications as ApplicationDescriptor[]) {
    for (const capability of app.consumes) {
      const namespace = capability.split('.')[0] ?? ''
      if (!namespace) continue
      const owner = namespaceOwners.get(namespace)
      if (owner === app.id) errors.push(`${app.id} consumes from its own namespace: ${capability}`)
      else if (!owner) errors.push(`${app.id} consumes ${capability} but no application owns namespace ${namespace}`)
    }
    for (const event of app.publishes) {
      const namespace = event.split('.')[0] ?? ''
      if (app.namespace && namespace !== app.namespace) {
        errors.push(`${app.id} publishes ${event} outside its namespace ${app.namespace}`)
      }
    }
  }

  return errors
}

export function parseRegistry(input: unknown): ApplicationRegistry {
  const errors = validateRegistry(input)
  if (errors.length) {
    throw new RegistryError(`Invalid application registry:\n- ${errors.join('\n- ')}`)
  }
  return input as ApplicationRegistry
}

export function findApplication(registry: ApplicationRegistry, id: string): ApplicationDescriptor {
  const app = registry.applications.find((entry) => entry.id === id)
  if (!app) throw new RegistryError(`Unknown application: ${id}`)
  return app
}

export function findByNamespace(
  registry: ApplicationRegistry,
  namespace: string,
): ApplicationDescriptor {
  const app = registry.applications.find((entry) => entry.namespace === namespace)
  if (!app) throw new RegistryError(`Unknown application namespace: ${namespace}`)
  return app
}

/**
 * Resolves transitive providers for an application's consumed capabilities.
 * Cycles are rejected: the ecosystem is a DAG, not a mesh.
 */
export function resolveProviders(registry: ApplicationRegistry, id: string): string[] {
  const visited = new Set<string>()
  const visiting = new Set<string>()
  const namespaceOwners = new Map(registry.applications.map((app) => [app.namespace, app.id]))

  const walk = (currentId: string, path: string[]): void => {
    if (visiting.has(currentId)) {
      throw new RegistryError(`Circular integration dependency: ${[...path, currentId].join(' -> ')}`)
    }
    if (visited.has(currentId)) return

    visiting.add(currentId)
    const app = findApplication(registry, currentId)
    for (const capability of app.consumes) {
      const providerId = namespaceOwners.get(capability.split('.')[0] ?? '')
      if (!providerId) continue
      visited.add(providerId)
      walk(providerId, [...path, currentId])
    }
    visiting.delete(currentId)
  }

  walk(id, [])
  visited.delete(id)
  return [...visited]
}

export function applicationsByEngine(registry: ApplicationRegistry): Record<string, string[]> {
  const output: Record<string, string[]> = {}
  for (const app of registry.applications) {
    const engine = app.database.engine
    output[engine] = [...(output[engine] ?? []), app.id]
  }
  return output
}
