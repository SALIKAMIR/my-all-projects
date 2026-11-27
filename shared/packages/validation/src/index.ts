/**
 * Shared zod request primitives.
 *
 * Applications compose these into their own domain schemas; the primitives exist so
 * email normalisation, password floors and id validation cannot drift apart.
 */

import { z } from 'zod'

export const emailSchema = z
  .string()
  .trim()
  .min(3, 'Email is required')
  .max(254, 'Email is too long')
  .email('Enter a valid email address')
  .transform((value) => value.toLowerCase())

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(200, 'Password is too long')
  .refine((value) => /[a-zA-Z]/.test(value), 'Password must include a letter')
  .refine((value) => /\d/.test(value), 'Password must include a number')

export function createPasswordSchema(minLength = 10) {
  return z
    .string()
    .min(minLength, `Password must be at least ${minLength} characters`)
    .max(200, 'Password is too long')
}

export const slugSchema = z
  .string()
  .trim()
  .min(2, 'Slug is required')
  .max(80, 'Slug is too long')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens')

export const uuidSchema = z.string().uuid('Enter a valid id')

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((value) => !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()), 'Enter a real date')

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
})

export const phoneSchema = z
  .string()
  .trim()
  .min(7, 'Enter a phone number')
  .max(20, 'Phone number is too long')
  .regex(/^[+()\d\s-]+$/, 'Use digits, spaces, +, - or parentheses')

export const organizationNameSchema = z.string().trim().min(2, 'Name is required').max(120, 'Name is too long')

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

export function firstFieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form'
    if (!fields[key]) fields[key] = issue.message
  }
  return fields
}
