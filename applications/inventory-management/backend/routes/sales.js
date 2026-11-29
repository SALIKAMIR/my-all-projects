import { Router } from 'express';
import { all, get, logActivity, run, tx } from '../db.js';
import { actorOf, bad, clamp, notFound, num, nowSql, round2, str } from '../utils.js';
import { applyStockDelta, resolveWarehouseId, warehouseStock } from '../lib/stock.js';
import { allocateSaleBatches, consumeBatchQuantity } from '../lib/batch-allocation.js';

export const salesRouter = Router();

const SALE_SELECT = `
  SELECT s.*, w.name AS warehouse_name, w.code AS warehouse_code,
    (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS line_count,
    (SELECT COALESCE(SUM(si.quantity), 0) FROM sale_items si WHERE si.sale_id = s.id) AS units
  FROM sales s
  LEFT JOIN warehouses w ON w.id = s.warehouse_id
`;

salesRouter.get('/', (req, res) => {
  const limit = clamp(num(req.query.limit, 25), 1, 200);
  const q = str(req.query.q);
  const params = [];
  let where = '';
  if (q) {
    where = 'WHERE s.order_number LIKE ? OR s.customer_name LIKE ?';
    params.push(`%${q}%`, `%${q}%`);
  }
  const items = all(`${SALE_SELECT} ${where} ORDER BY s.created_at DESC, s.id DESC LIMIT ?`, ...params, limit);
  const summary = get(`
    SELECT COALESCE(SUM(total), 0) AS revenue, COALESCE(SUM(total - cost_total), 0) AS profit, COUNT(*) AS orders
    FROM sales
  `);
  res.json({ items, summary });
});

salesRouter.get('/:id', (req, res) => {
  const sale = get(`${SALE_SELECT} WHERE s.id = ?`, num(req.params.id));
  if (!sale) notFound('Order not found');
  const items = all(
    `SELECT si.*, p.name, p.sku, p.emoji FROM sale_items si JOIN products p ON p.id = si.product_id WHERE si.sale_id = ?`,
    sale.id,
  ).map((item) => ({
    ...item,
    batch_allocations: all(
      `SELECT sib.quantity, sib.unit_cost, b.id AS batch_id, b.batch_number, b.exp_date
         FROM sale_item_batches sib
         JOIN batches b ON b.id = sib.batch_id
        WHERE sib.sale_item_id = ?
        ORDER BY sib.id`,
      item.id,
    ),
  }));
  res.json({ ...sale, items });
});

salesRouter.post('/', (req, res) => {
  const body = req.body ?? {};
  const lines = Array.isArray(body.items) ? body.items : [];
  if (!lines.length) bad('Add at least one product to the order');
  const warehouseId = resolveWarehouseId(body.warehouse_id);
  const actor = actorOf(req);

  const created = tx(() => {
    const prepared = [];
    const requested = new Map();
    for (const line of lines) {
      const product = get('SELECT * FROM products WHERE id = ?', num(line.product_id));
      if (!product) bad('A product in this order no longer exists');
      const qty = Math.max(1, Math.trunc(num(line.quantity, 1)));
      const unitPrice = round2(num(line.unit_price, product.sell_price));
      const gstRate = num(product.gst_rate, 5);
      requested.set(product.id, (requested.get(product.id) || 0) + qty);
      prepared.push({ product, qty, unitPrice, gstRate });
    }

    for (const [productId, qty] of requested) {
      const available = warehouseStock(productId, warehouseId);
      const product = prepared.find((line) => line.product.id === productId).product;
      if (qty > available) bad(`Only ${available} units of ${product.name} available in the selected warehouse`);
    }

    const subtotal = round2(prepared.reduce((s, l) => s + l.unitPrice * l.qty, 0));
    const discount = round2(Math.min(num(body.discount), subtotal));

    // GST on discounted taxable value per line
    let gstTotal = 0;
    const lineOut = prepared.map((l) => {
      const lineValue = l.unitPrice * l.qty;
      const lineShare = subtotal > 0 ? (lineValue / subtotal) * discount : 0;
      const taxableValue = round2(Math.max(0, lineValue - lineShare));
      const gstAmount = round2((taxableValue * l.gstRate) / 100);
      gstTotal += gstAmount;
      return { ...l, taxableValue, gstAmount };
    });
    gstTotal = round2(gstTotal);

    const cess = round2(num(body.cess, 0));
    const taxableForGst = round2(subtotal - discount);

    // TCS: 0.1% on B2B sales with GSTIN (section 52), configurable
    const customerType = str(body.customer_type, 'individual');
    const tcsRate = customerType === 'business' && str(body.customer_gstin).length >= 15 ? num(body.tcs_rate, 0.1) : 0;
    const tcsAmountManual = round2(num(body.tcs_amount, 0));
    const tcsFinal = tcsAmountManual > 0 ? tcsAmountManual : round2((taxableForGst + gstTotal + cess) * tcsRate / 100);

    // TDS: deducted by buyer, set manually or via rate
    const tdsRate = customerType === 'business' ? num(body.tds_rate, 0) : 0;
    const tdsManual = round2(num(body.tds_amount, 0));
    const tdsFinal = tdsManual > 0 ? tdsManual : round2((taxableForGst + gstTotal + cess) * tdsRate / 100);

    const total = round2(taxableForGst + gstTotal + cess + tcsFinal + tdsFinal);

    const nextId = (get('SELECT COALESCE(MAX(id), 0) AS m FROM sales').m ?? 0) + 1001;
    const orderNumber = `ORD-${nextId}`;

    const sale = run(
      `INSERT INTO sales (order_number, customer_id, warehouse_id, customer_name, customer_gstin, shipping_state, customer_type, payment_method, subtotal, discount, gst_total, cess, tcs_total, tds_total, total, cost_total, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      orderNumber,
      null,
      warehouseId,
      str(body.customer_name) || 'Walk-in',
      str(body.customer_gstin || ''),
      str(body.shipping_state || ''),
      customerType,
      str(body.payment_method, 'card') || 'card',
      subtotal,
      discount,
      gstTotal,
      cess,
      tcsFinal,
      tdsFinal,
      total,
      0,
      nowSql(),
    );
    let costTotal = 0;

    // record TCS/TDS in ledger
    if (tcsFinal > 0) {
      run(
        `INSERT INTO tcs_tds_ledger (sale_id, type, rate, taxable_amount, amount, description, created_at)
         VALUES (?, 'tcs', ?, ?, ?, ?, ?)`,
        sale.lastId,
        tcsRate,
        taxableForGst + gstTotal + cess,
        tcsFinal,
        'TCS collected under section 52',
        nowSql(),
      );
    }
    if (tdsFinal > 0) {
      run(
        `INSERT INTO tcs_tds_ledger (sale_id, type, rate, taxable_amount, amount, description, created_at)
         VALUES (?, 'tds', ?, ?, ?, ?, ?)`,
        sale.lastId,
        tdsRate,
        taxableForGst + gstTotal + cess,
        tdsFinal,
        'TDS deducted at source',
        nowSql(),
      );
    }

    // per-item TCS/TDS (proportional to line value)
    for (const line of lineOut) {
      const lineValue = line.unitPrice * line.qty;
      const lineShare = subtotal > 0 ? lineValue / subtotal : 0;
      const itemTcs = round2(tcsFinal * lineShare);
      const itemTds = round2(tdsFinal * lineShare);
      const allocations = allocateSaleBatches(line.product.id, warehouseId, line.qty);
      const saleItem = run(
        'INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, unit_cost, hsn_code, taxable_value, gst_amount, gst_rate, tcs_amount, tds_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        sale.lastId,
        line.product.id,
        line.qty,
        line.unitPrice,
        line.product.cost_price,
        line.product.hsn_code || '',
        line.taxableValue,
        line.gstAmount,
        line.gstRate,
        itemTcs,
        itemTds,
      );
      for (const allocation of allocations) {
        run(
          'INSERT INTO sale_item_batches (sale_item_id, batch_id, quantity, unit_cost) VALUES (?, ?, ?, ?)',
          saleItem.lastId,
          allocation.batch_id,
          allocation.quantity,
          allocation.unit_cost,
        );
        consumeBatchQuantity(allocation.batch_id, allocation.quantity);
        costTotal += allocation.unit_cost * allocation.quantity;
      }
      applyStockDelta(line.product.id, warehouseId, -line.qty);
      run(
        `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor, created_at)
         VALUES (?, 'out', ?, 'Sale', ?, ?, ?, ?)`,
        line.product.id,
        -line.qty,
        orderNumber,
        line.product.cost_price,
        actor,
        nowSql(),
      );
    }

    costTotal = round2(costTotal);
    run('UPDATE sales SET cost_total = ? WHERE id = ?', costTotal, sale.lastId);
    return { saleId: sale.lastId, total, orderNumber };
  });

  logActivity({
    action: 'sold',
    entity: 'sale',
    entityId: created.saleId,
    details: `Order ${created.orderNumber} closed at ₹${created.total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    tone: 'cyan',
    actor,
  });

  res.status(201).json(get(`${SALE_SELECT} WHERE s.id = ?`, created.saleId));
});
