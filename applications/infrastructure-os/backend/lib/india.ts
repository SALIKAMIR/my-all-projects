/**
 * Server-side Indian commercial helpers.
 *
 * Money is handled in integer paise so GST splits never accumulate floating
 * point drift. These helpers are a demonstration of centralised calculation:
 * they are not a statutory filing engine and do not claim GST compliance.
 */

export const DEFAULT_CURRENCY = 'INR';
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export function toPaise(value: unknown): number {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export type GstTreatment = 'taxable' | 'exempt' | 'nil_rated' | 'zero_rated' | 'non_gst';

export interface GstSplit {
  taxableValue: number;
  ratePercent: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  total: number;
}

/**
 * Split GST for one line or one document total.
 *
 * Intra-state supply (supplier state === place of supply) splits the rate
 * equally between CGST and SGST; inter-state supply charges the full rate as
 * IGST. Rounding is applied on paise with the remainder given to IGST so the
 * components always add back to the computed tax.
 */
export function splitGst(input: {
  taxableValue: unknown;
  ratePercent: unknown;
  intraState?: boolean;
  treatment?: GstTreatment;
}): GstSplit {
  const taxablePaise = toPaise(input.taxableValue);
  const rate = Number(input.ratePercent ?? 0);
  const treatment = input.treatment ?? 'taxable';
  const taxable = treatment === 'taxable' || treatment === 'zero_rated';
  const taxPaise = taxable && Number.isFinite(rate) ? Math.round((taxablePaise * rate) / 100) : 0;
  const intraState = input.intraState ?? true;
  const cgst = intraState ? Math.round(taxPaise / 2) : 0;
  const sgst = intraState ? taxPaise - cgst : 0;
  const igst = intraState ? 0 : taxPaise;
  return {
    taxableValue: fromPaise(taxablePaise),
    ratePercent: rate,
    cgst: fromPaise(cgst),
    sgst: fromPaise(sgst),
    igst: fromPaise(igst),
    totalTax: fromPaise(taxPaise),
    total: fromPaise(taxablePaise + taxPaise),
  };
}

/** Sum GST component-wise across document lines. */
export function summariseGst(lines: { taxableValue: unknown; ratePercent: unknown; treatment?: GstTreatment }[], intraState = true): GstSplit {
  let taxablePaise = 0;
  let taxPaise = 0;
  for (const line of lines) {
    const split = splitGst({ ...line, intraState });
    taxablePaise += toPaise(split.taxableValue);
    taxPaise += toPaise(split.totalTax);
  }
  const cgst = intraState ? Math.round(taxPaise / 2) : 0;
  const sgst = intraState ? taxPaise - cgst : 0;
  const igst = intraState ? 0 : taxPaise;
  return {
    taxableValue: fromPaise(taxablePaise),
    ratePercent: 0,
    cgst: fromPaise(cgst),
    sgst: fromPaise(sgst),
    igst: fromPaise(igst),
    totalTax: fromPaise(taxPaise),
    total: fromPaise(taxablePaise + taxPaise),
  };
}

/** Structural check only — verifies the 15-character GSTIN shape. */
export function isGstinShape(value: string): boolean {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value.trim().toUpperCase());
}

/** Structural check only — verifies the 10-character PAN shape. */
export function isPanShape(value: string): boolean {
  return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(value.trim().toUpperCase());
}

export function financialYearOf(value: Date | string = new Date()): string {
  const parsed = typeof value === 'string' ? new Date(value) : value;
  const year = parsed.getFullYear();
  const month = parsed.getMonth() + 1;
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}
