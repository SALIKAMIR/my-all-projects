import { z } from 'zod';
import { slugSchema, identifierSchema } from './common.js';

export const createOrganizationSchema = z.object({
  name: identifierSchema,
  slug: slugSchema,
  profile: z.object({
    description: z.string().optional(),
    logo_url: z.string().url().optional(),
    cover_image_url: z.string().url().optional(),
    cuisine_type: z.string().optional(),
    service_types: z.array(z.string()).optional(),
    tags: z.array(z.string()).optional(),
  }).optional(),
  taxSettings: z.object({
    gst_enabled: z.boolean().default(true),
    gstin: z.string().optional(),
    cgst_rate: z.number().min(0).max(100).default(9),
    sgst_rate: z.number().min(0).max(100).default(9),
    igst_rate: z.number().min(0).max(100).default(18),
    cess_rate: z.number().min(0).max(100).default(0),
    tax_number_for_invoices: z.string().optional(),
  }).optional(),
  fssaiDetails: z.object({
    fssai_license_number: z.string().optional(),
    fssai_state: z.string().optional(),
    food_business_category: z.string().optional(),
    establishment_name: z.string().optional(),
  }).optional(),
  publicOrderingEnabled: z.boolean().default(false),
});

export const updateOrganizationSchema = createOrganizationSchema.partial();
