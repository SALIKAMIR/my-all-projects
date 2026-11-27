/**
 * File storage contracts and tenant-safe object keys.
 *
 * Keys are always prefixed with the organization id, so a bug in one application
 * cannot overwrite another tenant's object even in a shared bucket.
 */

export const DEFAULT_MAX_UPLOAD_BYTES = 15 * 1024 * 1024

export interface StoredFileMeta {
  key: string
  filename: string
  contentType: string
  size: number
  organizationId: string
  uploadedBy?: string
  uploadedAt: string
}

export class FileValidationError extends Error {
  readonly code: string

  constructor(message: string, code = 'FILE_REJECTED') {
    super(message)
    this.name = 'FileValidationError'
    this.code = code
  }
}

/** Strips directories, control characters and Windows-reserved names. */
export function sanitizeFilename(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? 'file'
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"|?*]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')

  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i
  const safe = cleaned || 'file'
  return reserved.test(safe) ? `file-${safe}` : safe.slice(0, 180)
}

export function buildObjectKey(input: {
  organizationId: string
  category: string
  filename: string
  now?: Date
  unique?: string
}): string {
  if (!input.organizationId) throw new FileValidationError('Organization context is required')
  const now = input.now ?? new Date()
  const year = now.getUTCFullYear()
  const month = String(now.getUTCMonth() + 1).padStart(2, '0')
  const category = sanitizeFilename(input.category || 'general').toLowerCase()
  const unique = input.unique ?? `${now.getTime().toString(36)}`
  return `${input.organizationId}/${category}/${year}/${month}/${unique}-${sanitizeFilename(input.filename)}`
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
}

export function assertUploadAllowed(input: {
  filename: string
  size: number
  contentType?: string
  allowedContentTypes?: readonly string[]
  maxBytes?: number
}): void {
  const maxBytes = input.maxBytes ?? DEFAULT_MAX_UPLOAD_BYTES
  if (!Number.isFinite(input.size) || input.size <= 0) {
    throw new FileValidationError('File is empty', 'FILE_EMPTY')
  }
  if (input.size > maxBytes) {
    throw new FileValidationError(`File exceeds the ${formatFileSize(maxBytes)} limit`, 'FILE_TOO_LARGE')
  }
  if (input.allowedContentTypes?.length) {
    const allowed = input.allowedContentTypes.map((type) => type.toLowerCase())
    const actual = (input.contentType ?? '').toLowerCase()
    const matches = allowed.some((type) =>
      type.endsWith('/*') ? actual.startsWith(type.slice(0, -1)) : type === actual,
    )
    if (!matches) {
      throw new FileValidationError(`Unsupported file type: ${actual || 'unknown'}`, 'FILE_TYPE_REJECTED')
    }
  }
  if (sanitizeFilename(input.filename) === 'file' && !input.filename.trim()) {
    throw new FileValidationError('Filename is required', 'FILE_NAME_REQUIRED')
  }
}
