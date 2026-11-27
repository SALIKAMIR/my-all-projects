import { z } from 'zod';
import { INDIAN_PHONE_REGEX } from '@esenziat/config';

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(25),
});

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(25),
  sortBy: z.string().optional(),
  sortDir: z.enum(['asc', 'desc']).default('desc').optional(),
  search: z.string().optional(),
});

export const uuidSchema = z.string().uuid();
export const maybeUuidSchema = z.string().uuid().nullable();

export const phoneSchema = z
  .string()
  .regex(INDIAN_PHONE_REGEX, 'Invalid Indian phone number')
  .optional()
  .or(z.literal(''));

export const emailSchema = z.string().email('Invalid email');

export const positiveAmountSchema = z
  .number({ required_error: 'Amount is required' })
  .min(0, 'Amount must be positive')
  .max(1_000_000_000, 'Amount is too large');

export const identifierSchema = z.string().min(1).max(255);
export const slugSchema = z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid slug');
