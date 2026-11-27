import { Router } from 'express';
import { all, get } from '../db.js';
import { round2, str } from '../utils.js';

export const dashboardRouter = Router();

// Local calendar month key. `toISOString()` would shift IST midnight into the
// previous UTC month and mislabel every revenue bucket.
const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

dashboardRouter.get('/', (req, res) => {
  const period = str(req.query.period, '30d'); // today, yesterday, 7d, 30d, thisMonth, prevMonth
  let dateFilter = "datetime('now', '-30 days')";
  let prevDateFilter = "datetime('now', '-60 days') AND created_at < datetime('now', '-30 days')";

  if (period === 'today') {
    dateFilter = "date('now')";
    prevDateFilter = "date('now', '-1 day') AND created_at < date('now')";
  } else if (period === 'yesterday') {
    dateFilter = "date('now', '-1 day') AND created_at < date('now')";
    prevDateFilter = "date('now', '-2 day') AND created_at < date('now', '-1 day')";
  } else if (period === '7d') {
    dateFilter = "datetime('now', '-7 days')";
    prevDateFilter = "datetime('now', '-14 days') AND created_at < datetime('now', '-7 days')";
  } else if (period === 'thisMonth') {
    dateFilter = "date('now', 'start of month')";
    prevDateFilter = "date('now', 'start of month', '-1 month') AND created_at < date('now', 'start of month')";
  } else if (period === 'prevMonth') {
    dateFilter = "date('now', 'start of month', '-1 month') AND created_at < date('now', 'start of month')";
    prevDateFilter = "date('now', 'start of month', '-2 month') AND created_at < date('now', 'start of month', '-1 month')";
  }

  const inventory = get(`
    SELECT COUNT(*) AS products,
           COALESCE(SUM(stock), 0) AS units,
           COALESCE(SUM(stock * cost_price), 0) AS cost_value,
           COALESCE(SUM(stock * sell_price), 0) AS retail_value,
           COALESCE(SUM(CASE WHEN stock > 0 AND stock <= reorder_level THEN 1 ELSE 0 END), 0) AS low,
           COALESCE(SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END), 0) AS out
    FROM products WHERE status = 'active'
  `);

  const salesFiltered = get(`
    SELECT COALESCE(SUM(total), 0) AS revenue, COALESCE(SUM(total - cost_total), 0) AS profit,
           COUNT(*) AS orders, COALESCE(AVG(total), 0) AS avg_order
    FROM sales WHERE created_at >= ${dateFilter}
  `);

  const salesPrev = get(`
    SELECT COALESCE(SUM(total), 0) AS revenue, COUNT(*) AS orders
    FROM sales WHERE created_at >= ${prevDateFilter}
  `);

  const flow = get(`
    SELECT COALESCE(SUM(CASE WHEN quantity > 0 THEN quantity ELSE 0 END), 0) AS units_in,
           COALESCE(SUM(CASE WHEN quantity < 0 THEN -quantity ELSE 0 END), 0) AS units_out
    FROM movements WHERE created_at >= ${dateFilter}
  `);

  const purchasesFiltered = get(`
    SELECT COALESCE(SUM(total), 0) AS total_spend, COUNT(*) AS orders
    FROM purchases WHERE created_at >= ${dateFilter} AND status = 'received'
  `);

  const expensesFiltered = get(`
    SELECT COALESCE(SUM(amount), 0) AS total_expenses, COUNT(*) AS count
    FROM expenses WHERE expense_date >= ${dateFilter.includes('date(') ? dateFilter : "date('now', '-30 days')"}
  `);

  const customerCount = get('SELECT COUNT(*) AS c FROM customers WHERE is_active = 1').c;
  const supplierCount = get('SELECT COUNT(*) AS c FROM suppliers').c;
  const categoryCount = get('SELECT COUNT(*) AS c FROM categories').c;

  /* ----- 8 month revenue series ----- */
  const rows = all(`
    SELECT substr(created_at, 1, 7) AS month,
           COALESCE(SUM(total), 0) AS revenue,
           COALESCE(SUM(cost_total), 0) AS cost,
           COUNT(*) AS orders
    FROM sales GROUP BY month ORDER BY month DESC LIMIT 8
  `).reverse();

  const byMonth = new Map(rows.map((r) => [r.month, r]));
  const revenueSeries = [];
  const today = new Date();
  for (let i = 7; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const key = monthKey(d);
    const row = byMonth.get(key);
    revenueSeries.push({
      month: key,
      label: d.toLocaleDateString('en-US', { month: 'short' }),
      revenue: round2(row?.revenue ?? 0),
      cost: round2(row?.cost ?? 0),
      profit: round2((row?.revenue ?? 0) - (row?.cost ?? 0)),
      orders: row?.orders ?? 0,
    });
  }

  const categoryBreakdown = all(`
    SELECT c.name, c.color,
           COUNT(p.id) AS products,
           COALESCE(SUM(p.stock), 0) AS units,
           COALESCE(SUM(p.stock * p.cost_price), 0) AS value
    FROM categories c LEFT JOIN products p ON p.category_id = c.id
    GROUP BY c.id ORDER BY value DESC
  `).map((c) => ({ ...c, value: round2(c.value) }));

  const lowStock = all(`
    SELECT p.id, p.name, p.sku, p.stock, p.reorder_level, p.emoji, p.unit, p.cost_price,
           c.name AS category_name, c.color AS category_color
    FROM products p LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.status = 'active' AND p.stock <= p.reorder_level
    ORDER BY (p.stock * 1.0) / NULLIF(p.reorder_level, 0) ASC, p.stock ASC LIMIT 7
  `);

  const topProducts = all(`
    SELECT p.id, p.name, p.sku, p.emoji, COALESCE(SUM(si.quantity), 0) AS units,
           COALESCE(SUM(si.quantity * si.unit_price), 0) AS revenue
    FROM sale_items si JOIN products p ON p.id = si.product_id
    JOIN sales s ON s.id = si.sale_id
    WHERE s.created_at >= ${dateFilter}
    GROUP BY p.id ORDER BY revenue DESC LIMIT 5
  `).map((p) => ({ ...p, revenue: round2(p.revenue) }));

  const recentActivity = all('SELECT * FROM activity ORDER BY created_at DESC, id DESC LIMIT 9');

  const movementSeries = all(`
    SELECT substr(created_at, 1, 10) AS day,
           COALESCE(SUM(CASE WHEN quantity > 0 THEN quantity ELSE 0 END), 0) AS inbound,
           COALESCE(SUM(CASE WHEN quantity < 0 THEN -quantity ELSE 0 END), 0) AS outbound
    FROM movements WHERE created_at >= datetime('now', '-6 days')
    GROUP BY day ORDER BY day ASC
  `);
  const flowMap = new Map(movementSeries.map((m) => [m.day, m]));
  const weekFlow = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    const row = flowMap.get(key);
    weekFlow.push({
      day: d.toLocaleDateString('en-US', { weekday: 'short' }),
      inbound: row?.inbound ?? 0,
      outbound: row?.outbound ?? 0,
    });
  }

  const revenueGrowth = salesPrev.revenue > 0 ? round2(((salesFiltered.revenue - salesPrev.revenue) / salesPrev.revenue) * 100) : 100;
  const netProfit = round2(salesFiltered.profit - (expensesFiltered?.total_expenses || 0));

  // Deterministic Inventory Intelligence Metrics
  const turnoverRatio = inventory.cost_value > 0 ? round2((salesFiltered.revenue / inventory.cost_value) * 100) / 100 : 0;
  const deadStock = all(`
    SELECT p.id, p.name, p.sku, p.stock, p.cost_price, (p.stock * p.cost_price) AS valuation
    FROM products p
    WHERE p.status = 'active' AND p.stock > 0
      AND p.id NOT IN (SELECT DISTINCT product_id FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE s.created_at >= datetime('now', '-90 days'))
    ORDER BY valuation DESC LIMIT 5
  `).map(r => ({ ...r, valuation: round2(r.valuation) }));

  const deadStockValuation = deadStock.reduce((acc, it) => acc + it.valuation, 0);

  const pendingReceiving = get(`
    SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS total_val
    FROM purchases WHERE status = 'pending'
  `) || { count: 0, total_val: 0 };

  const pendingTransfers = get(`
    SELECT COUNT(*) AS count, COALESCE(SUM(sti.quantity), 0) AS total_qty
    FROM stock_transfers st
    JOIN stock_transfer_items sti ON sti.transfer_id = st.id
    WHERE st.status = 'in_transit'
  `) || { count: 0, total_qty: 0 };

  res.json({
    kpis: {
      products: inventory.products,
      units: inventory.units,
      cost_value: round2(inventory.cost_value),
      retail_value: round2(inventory.retail_value),
      potential_profit: round2(inventory.retail_value - inventory.cost_value),
      low: inventory.low,
      out: inventory.out,
      customers: customerCount,
      suppliers: supplierCount,
      categories: categoryCount,
      revenue_30d: round2(salesFiltered.revenue),
      profit_30d: round2(salesFiltered.profit),
      net_profit: netProfit,
      expenses: round2(expensesFiltered?.total_expenses || 0),
      purchases_spend: round2(purchasesFiltered?.total_spend || 0),
      orders_30d: salesFiltered.orders,
      avg_order: round2(salesFiltered.avg_order),
      revenue_growth: revenueGrowth,
      units_in_30d: flow.units_in,
      units_out_30d: flow.units_out,
      margin_pct: salesFiltered.revenue > 0 ? round2((salesFiltered.profit / salesFiltered.revenue) * 100) : 0,
      health_pct: inventory.products > 0 ? round2(((inventory.products - inventory.low - inventory.out) / inventory.products) * 100) : 100,
      revenue_prev: round2(salesPrev.revenue),
      turnover_ratio: turnoverRatio,
      dead_stock_valuation: round2(deadStockValuation),
      pending_receiving_count: pendingReceiving.count,
      pending_receiving_val: round2(pendingReceiving.total_val),
      pending_transfers_count: pendingTransfers.count,
      pending_transfers_qty: pendingTransfers.total_qty,
    },
    deadStock,
    revenueSeries,
    categoryBreakdown,
    lowStock,
    topProducts,
    recentActivity,
    weekFlow,
    period,
  });
});
