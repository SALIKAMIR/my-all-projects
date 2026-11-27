import { db, type SqlClient } from '../../db/client.js';
import { badRequest } from '../../lib/errors.js';

export interface BoqCalculationInput {
  length?: number | null;
  width?: number | null;
  height?: number | null;
  quantity?: number | null;
  rate?: number | null;
  taxPercent?: number | null;
  formula?: string | null;
  isGroup?: boolean;
}

export interface BoqCalculation {
  quantity: number;
  amount: number;
  total: number;
}

const SUPPORTED_FORMULAS = ['AREA', 'VOLUME', 'LENGTH', 'PERIMETER', 'MANUAL', 'COUNT'] as const;

function num(value: number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw badRequest('BOQ dimensions, quantities and rates must be non-negative numbers');
  }
  return parsed;
}

function round(value: number, places = 4): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

/**
 * Deterministic measurement rules. Expressions are never passed to an
 * evaluator: only the named formulas below are accepted.
 */
export function calculateBoqItem(input: BoqCalculationInput): BoqCalculation {
  if (input.isGroup) return { quantity: 0, amount: 0, total: 0 };
  const length = num(input.length);
  const width = num(input.width);
  const height = num(input.height);
  const rate = num(input.rate);
  const taxPercent = num(input.taxPercent);
  const formula = (input.formula ?? 'MANUAL').toString().trim().toUpperCase();
  let quantity = num(input.quantity);

  switch (formula) {
    case 'AREA':
      quantity = round(length * width, 4);
      break;
    case 'VOLUME':
      quantity = round(length * width * height, 4);
      break;
    case 'LENGTH':
      quantity = round(length, 4);
      break;
    case 'PERIMETER':
      quantity = round(2 * (length + width), 4);
      break;
    case 'COUNT':
      quantity = Math.max(0, Math.round(quantity));
      break;
    case 'MANUAL':
    case '':
      break;
    default:
      throw badRequest(`Unsupported formula "${input.formula}". Use one of ${SUPPORTED_FORMULAS.join(', ')}.`);
  }

  const amount = round(quantity * rate, 4);
  const total = round(amount * (1 + taxPercent / 100), 4);
  return { quantity, amount, total };
}

export interface BoqTotals {
  subtotal: number;
  tax: number;
  total: number;
  itemCount: number;
  [key: string]: number;
}

/** Recomputes every line and writes derived totals back to the database. */
export async function recalculateBoq(boqId: string, companyId: string, tx: SqlClient = db): Promise<BoqTotals> {
  const boqResult = await tx.query<{ tax_percent: string }>(
    'SELECT tax_percent FROM boqs WHERE id = $1 AND company_id = $2',
    [boqId, companyId],
  );
  const boq = boqResult.rows[0];
  if (!boq) throw badRequest('BOQ not found');

  const items = await tx.query<{
    id: string;
    parent_id: string | null;
    length: string | null;
    width: string | null;
    height: string | null;
    quantity: string | null;
    rate: string | null;
    tax_percent: string;
    formula: string | null;
    is_group: boolean;
    sort_order: number;
  }>('SELECT * FROM boq_items WHERE boq_id = $1 ORDER BY sort_order, item_no', [boqId]);

  const computed = new Map<string, BoqCalculation>();
  for (const item of items.rows) {
    const result = calculateBoqItem({
      length: item.length === null ? null : Number(item.length),
      width: item.width === null ? null : Number(item.width),
      height: item.height === null ? null : Number(item.height),
      quantity: item.quantity === null ? null : Number(item.quantity),
      rate: item.rate === null ? null : Number(item.rate),
      taxPercent: Number(item.tax_percent),
      formula: item.formula,
      isGroup: item.is_group,
    });
    computed.set(item.id, result);
    await tx.query('UPDATE boq_items SET quantity = $1, amount = $2, total = $3, updated_at = now() WHERE id = $4', [
      result.quantity,
      result.amount,
      result.total,
      item.id,
    ]);
  }

  // Group rows aggregate their children.
  const groups = items.rows.filter((item) => item.is_group);
  for (const group of groups) {
    const children = items.rows.filter((item) => item.parent_id === group.id);
    const amount = children.reduce((sum, child) => sum + (computed.get(child.id)?.amount ?? 0), 0);
    const tax = children.reduce((sum, child) => sum + (computed.get(child.id)?.total ?? 0) - (computed.get(child.id)?.amount ?? 0), 0);
    const total = amount + tax;
    computed.set(group.id, { quantity: 0, amount: round(amount), total: round(total) });
    await tx.query('UPDATE boq_items SET quantity = 0, amount = $1, total = $2, updated_at = now() WHERE id = $3', [
      round(amount),
      round(total),
      group.id,
    ]);
  }

  const leaves = items.rows.filter((item) => !item.is_group);
  const subtotal = leaves.reduce((sum, item) => sum + (computed.get(item.id)?.amount ?? 0), 0);
  const lineTax = leaves.reduce(
    (sum, item) => sum + ((computed.get(item.id)?.total ?? 0) - (computed.get(item.id)?.amount ?? 0)),
    0,
  );

  const totals: BoqTotals = {
    subtotal: round(subtotal, 2),
    tax: round(lineTax, 2),
    total: round(subtotal + lineTax, 2),
    itemCount: items.rows.length,
  };
  await tx.query('UPDATE boqs SET totals = $1, updated_at = now() WHERE id = $2 AND company_id = $3', [
    JSON.stringify(totals),
    boqId,
    companyId,
  ]);
  return totals;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      current.push(field.trim());
      field = '';
    } else if (char === '\n') {
      current.push(field.trim());
      rows.push(current);
      current = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }
  if (field.length || current.length) {
    current.push(field.trim());
    rows.push(current);
  }
  return rows.filter((row) => row.some((cell) => cell !== ''));
}
