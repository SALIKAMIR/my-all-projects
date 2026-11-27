/**
 * India-first application constants.
 *
 * This deployment is designed around Indian construction practice: INR
 * currency, `en-IN` number grouping, Asia/Kolkata time, DD-MM-YYYY dates,
 * metric measurements and GST-based taxation. Components must read these
 * values from here (or from the formatting utilities) rather than hardcoding
 * a locale or currency in individual files.
 */
export const LOCALE = 'en-IN';
export const CURRENCY = 'INR';
export const CURRENCY_SYMBOL = '₹';
export const TIMEZONE = 'Asia/Kolkata';

/** Indian financial year runs 1 April → 31 March. */
export const FINANCIAL_YEAR_START_MONTH = 4;

export const IN_STATES: { code: string; name: string }[] = [
  { code: 'AN', name: 'Andaman and Nicobar Islands' },
  { code: 'AP', name: 'Andhra Pradesh' },
  { code: 'AR', name: 'Arunachal Pradesh' },
  { code: 'AS', name: 'Assam' },
  { code: 'BR', name: 'Bihar' },
  { code: 'CH', name: 'Chandigarh' },
  { code: 'CT', name: 'Chhattisgarh' },
  { code: 'DN', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: 'DL', name: 'Delhi' },
  { code: 'GA', name: 'Goa' },
  { code: 'GJ', name: 'Gujarat' },
  { code: 'HR', name: 'Haryana' },
  { code: 'HP', name: 'Himachal Pradesh' },
  { code: 'JK', name: 'Jammu and Kashmir' },
  { code: 'JH', name: 'Jharkhand' },
  { code: 'KA', name: 'Karnataka' },
  { code: 'KL', name: 'Kerala' },
  { code: 'LA', name: 'Ladakh' },
  { code: 'LD', name: 'Lakshadweep' },
  { code: 'MP', name: 'Madhya Pradesh' },
  { code: 'MH', name: 'Maharashtra' },
  { code: 'MN', name: 'Manipur' },
  { code: 'ML', name: 'Meghalaya' },
  { code: 'MZ', name: 'Mizoram' },
  { code: 'NL', name: 'Nagaland' },
  { code: 'OR', name: 'Odisha' },
  { code: 'PY', name: 'Puducherry' },
  { code: 'PB', name: 'Punjab' },
  { code: 'RJ', name: 'Rajasthan' },
  { code: 'SK', name: 'Sikkim' },
  { code: 'TN', name: 'Tamil Nadu' },
  { code: 'TG', name: 'Telangana' },
  { code: 'TR', name: 'Tripura' },
  { code: 'UP', name: 'Uttar Pradesh' },
  { code: 'UT', name: 'Uttarakhand' },
  { code: 'WB', name: 'West Bengal' },
];

export function stateName(code: string | null | undefined): string {
  if (!code) return '—';
  return IN_STATES.find((state) => state.code === String(code).toUpperCase())?.name ?? String(code);
}

/**
 * Configurable GST slabs. These are selectable defaults, not statutory advice:
 * the applicable rate for a line item is stored on the item itself and can be
 * overridden per record.
 */
export const GST_SLABS = [0, 0.25, 3, 5, 12, 18, 28] as const;

export const GST_TREATMENTS = [
  { value: 'taxable', label: 'Taxable' },
  { value: 'exempt', label: 'Exempt' },
  { value: 'nil_rated', label: 'Nil rated' },
  { value: 'zero_rated', label: 'Zero rated' },
  { value: 'non_gst', label: 'Outside GST' },
] as const;

export type GstTreatment = (typeof GST_TREATMENTS)[number]['value'];

/** Indian financial year label for a date, e.g. 2026-05-10 → "2026-27". */
export function financialYear(value: Date | string = new Date()): string {
  const parsed = typeof value === 'string' ? new Date(value) : value;
  const year = Number.isNaN(parsed.getTime()) ? new Date().getFullYear() : parsed.getFullYear();
  const month = Number.isNaN(parsed.getTime()) ? new Date().getMonth() + 1 : parsed.getMonth() + 1;
  const start = month >= FINANCIAL_YEAR_START_MONTH ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** Inclusive date range of an Indian financial year label. */
export function financialYearRange(label: string): { from: string; to: string } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(label);
  if (!match) return null;
  const start = Number(match[1]);
  return { from: `${start}-04-01`, to: `${start + 1}-03-31` };
}

/** Metric measurement units used by the platform, with base-unit metadata. */
export const MEASUREMENT_UNITS = [
  { code: 'mm', label: 'Millimetre', family: 'length', base: 'mm', factor: 1 },
  { code: 'cm', label: 'Centimetre', family: 'length', base: 'mm', factor: 10 },
  { code: 'm', label: 'Metre', family: 'length', base: 'mm', factor: 1000 },
  { code: 'rm', label: 'Running metre', family: 'length', base: 'mm', factor: 1000 },
  { code: 'm2', label: 'Square metre', family: 'area', base: 'm2', factor: 1 },
  { code: 'm3', label: 'Cubic metre', family: 'volume', base: 'm3', factor: 1 },
  { code: 'kg', label: 'Kilogram', family: 'mass', base: 'kg', factor: 1 },
  { code: 't', label: 'Tonne', family: 'mass', base: 'kg', factor: 1000 },
  { code: 'l', label: 'Litre', family: 'volume-liquid', base: 'l', factor: 1 },
  { code: 'hr', label: 'Hour', family: 'time', base: 'hr', factor: 1 },
  { code: 'day', label: 'Day', family: 'time', base: 'day', factor: 1 },
  { code: 'no', label: 'Number', family: 'count', base: 'no', factor: 1 },
] as const;
