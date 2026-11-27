import { z } from 'zod';
import { slugSchema, identifierSchema, phoneSchema } from './common.js';

export const operatingHoursSchema = z.record(z.string(), z.array(z.object({ open: z.string(), close: z.string(), closed: z.boolean().default(false) })));

export const createBranchSchema = z.object({
  name: identifierSchema,
  slug: slugSchema,
  code: z.string().max(50).optional(),
  type: z.enum(['outlet', 'head_office', 'cloud_kitchen', 'delivery_hub', 'kiosk']),
  address: z.object({
    address_line1: z.string().optional(),
    address_line2: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    pincode: z.string().optional(),
    country: z.string().default('India'),
  }).optional(),
  contact: z.object({
    phone: phoneSchema,
    email: z.string().email().optional(),
    website: z.string().url().optional(),
  }).optional(),
  operatingHours: z.record(z.string(), z.array(z.object({
    open: z.string(),
    close: z.string(),
    closed: z.boolean().default(false),
  }))).optional(),
  publicOrderingEnabled: z.boolean().default(false),
  minimumOrderValue: z.number().min(0).optional(),
  deliveryCharge: z.number().min(0).optional(),
  deliveryZones: z.array(z.object({
    zone_name: z.string(),
    delivery_charge: z.number().min(0),
    minimum_order_value: z.number().min(0),
  })).optional(),
});

export const updateBranchSchema = createBranchSchema.partial();
