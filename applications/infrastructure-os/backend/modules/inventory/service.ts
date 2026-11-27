import type { SqlClient } from '../../db/client.js';
import { conflict } from '../../lib/errors.js';
import { uuid } from '../../lib/crypto.js';

export type StockMovementType =
  | 'receipt'
  | 'issue'
  | 'transfer_in'
  | 'transfer_out'
  | 'adjustment'
  | 'consumption'
  | 'reversal';

export interface StockMovementInput {
  companyId: string;
  projectId?: string | null;
  warehouseId: string;
  itemId: string;
  type: StockMovementType;
  /** Signed quantity: positive increases stock, negative decreases it. */
  quantity: number;
  unitCost?: number;
  referenceType?: string | null;
  referenceId?: string | null;
  note?: string | null;
  reason?: string | null;
  userId?: string | null;
}

export interface StockMovementResult {
  transactionId: string;
  balance: number;
  avgCost: number;
}

/**
 * Applies one stock movement inside an existing transaction. Stock can never
 * become negative: the balance row is locked, checked, then written.
 */
export async function postStockMovement(
  tx: SqlClient,
  input: StockMovementInput,
): Promise<StockMovementResult> {
  if (!Number.isFinite(input.quantity) || input.quantity === 0) {
    throw conflict('Stock movement quantity must be a non-zero number');
  }
  const balanceResult = await tx.query<{ quantity: string; avg_cost: string }>(
    'SELECT quantity, avg_cost FROM stock_balances WHERE warehouse_id = $1 AND item_id = $2 FOR UPDATE',
    [input.warehouseId, input.itemId],
  );
  const current = balanceResult.rows[0];
  const currentQty = current ? Number(current.quantity) : 0;
  const currentAvg = current ? Number(current.avg_cost) : 0;

  const newQty = currentQty + input.quantity;
  if (newQty < 0) {
    throw conflict(
      `Insufficient stock: ${Math.abs(input.quantity)} requested but only ${currentQty} available in this warehouse.`,
    );
  }

  let newAvg = currentAvg;
  if (input.quantity > 0) {
    const unitCost = input.unitCost ?? currentAvg;
    newAvg = newQty > 0 ? (currentQty * currentAvg + input.quantity * unitCost) / newQty : unitCost;
  }

  await tx.query(
    `INSERT INTO stock_balances (company_id, warehouse_id, item_id, quantity, avg_cost, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (warehouse_id, item_id)
     DO UPDATE SET quantity = EXCLUDED.quantity, avg_cost = EXCLUDED.avg_cost, updated_at = now()`,
    [input.companyId, input.warehouseId, input.itemId, newQty, newAvg],
  );

  const transactionId = uuid();
  await tx.query(
    `INSERT INTO stock_transactions (id, company_id, project_id, warehouse_id, item_id, type, quantity,
                                     unit_cost, reference_type, reference_id, note, reason, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      transactionId,
      input.companyId,
      input.projectId ?? null,
      input.warehouseId,
      input.itemId,
      input.type,
      input.quantity,
      input.unitCost ?? newAvg,
      input.referenceType ?? null,
      input.referenceId ?? null,
      input.note ?? null,
      input.reason ?? null,
      input.userId ?? null,
    ],
  );

  return { transactionId, balance: newQty, avgCost: newAvg };
}

export async function assertWarehouse(companyId: string, warehouseId: string, tx: SqlClient): Promise<void> {
  const { rows } = await tx.query('SELECT 1 FROM warehouses WHERE id = $1 AND company_id = $2', [
    warehouseId,
    companyId,
  ]);
  if (!rows.length) throw conflict('That warehouse does not belong to this company');
}

export async function nextDocumentNumber(
  tx: SqlClient,
  table: string,
  companyId: string,
  prefix: string,
): Promise<string> {
  const allowed = ['purchase_orders', 'purchase_requisitions', 'goods_receipts', 'invoices'];
  if (!allowed.includes(table)) throw conflict('Unsupported document table');
  const { rows } = await tx.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM ${table} WHERE company_id = $1`,
    [companyId],
  );
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(Number(rows[0]?.count ?? 0) + 1).padStart(4, '0')}`;
}
