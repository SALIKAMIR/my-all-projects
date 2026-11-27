import { z } from 'zod';

export function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  return schema.parse(body);
}

export const idSchema = z.string().uuid('A valid identifier is required');

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  q: z.string().trim().max(200).optional(),
});

export const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the YYYY-MM-DD format')
  .optional()
  .nullable();

export function nullableString(max = 2000) {
  return z.string().max(max).optional().nullable();
}

export const money = z.coerce.number().min(0, 'Amount cannot be negative').finite();

export const percent = z.coerce.number().min(0).max(100);

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
