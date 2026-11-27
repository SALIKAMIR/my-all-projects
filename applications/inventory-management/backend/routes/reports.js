import { Router } from 'express';
import { all, get } from '../db.js';
import { round2 } from '../utils.js';

export const reportsRouter = Router();

reportsRouter.get('/', (_req, res) => {
  const valuation = all(`
    SELECT c.name, c.color,
      COUNT(p.id) AS products,
      COALESCE(SUM(p.stock), 0) AS units,
      COALESCE(SUM(p.stock * p.cost_price), 0) AS cost_value,
      COALESCE(SUM(p.stock * p.sell_price), 0) AS retail_value
    FROM categories c LEFT JOIN products p ON p.category_id = c.id
    GROUP BY c.id ORDER BY cost_value DESC
  `).map((r) => ({ ...r, cost_value: round2(r.cost_value), retail_value: round2(r.retail_value) }));

  const monthly = all(`
    SELECT substr(created_at, 1, 7) AS month,
      COALESCE(SUM(total), 0) AS revenue,
      COALESCE(SUM(cost_total), 0) AS cost,
      COUNT(*) AS orders
    FROM sales GROUP BY month ORDER BY month DESC LIMIT 12
  `)
    .reverse()
    .map((r) => ({
      ...r,
      revenue: round2(r.revenue),
      cost: round2(r.cost),
      profit: round2(r.revenue - r.cost),
    }));

  const paymentMix = all(`
    SELECT payment_method AS method, COALESCE(SUM(total), 0) AS total, COUNT(*) AS orders
    FROM sales GROUP BY payment_method ORDER BY total DESC
  `).map((r) => ({ ...r, total: round2(r.total) }));

  const topSellers = all(`
    SELECT p.id, p.name, p.sku, p.emoji, c.name AS category_name, c.color AS category_color,
      COALESCE(SUM(si.quantity), 0) AS units,
      COALESCE(SUM(si.quantity * si.unit_price), 0) AS revenue,
      COALESCE(SUM(si.quantity * (si.unit_price - si.unit_cost)), 0) AS profit
    FROM sale_items si
    JOIN sales s ON s.id = si.sale_id
    JOIN products p ON p.id = si.product_id
    LEFT JOIN categories c ON c.id = p.category_id
    GROUP BY p.id ORDER BY revenue DESC LIMIT 10
  `).map((r) => ({ ...r, revenue: round2(r.revenue), profit: round2(r.profit) }));

  const supplierSpend = all(`
    SELECT s.id, s.name,
      COUNT(DISTINCT p.id) AS products,
      COALESCE(SUM(CASE WHEN po.status = 'received' THEN po.total ELSE 0 END), 0) AS spend,
      COUNT(CASE WHEN po.status = 'received' THEN 1 END) AS orders
    FROM suppliers s
    LEFT JOIN products p ON p.supplier_id = s.id
    LEFT JOIN purchases po ON po.supplier_id = s.id
    GROUP BY s.id ORDER BY spend DESC
  `).map((r) => ({ ...r, spend: round2(r.spend) }));

  const deadStock = all(`
    SELECT p.id, p.name, p.sku, p.emoji, p.stock, p.stock * p.cost_price AS tied_capital,
           MAX(s.created_at) AS last_sold
    FROM products p
    LEFT JOIN sale_items si ON si.product_id = p.id
    LEFT JOIN sales s ON s.id = si.sale_id
    GROUP BY p.id
    HAVING p.stock > 0 AND (MAX(s.created_at) IS NULL OR MAX(s.created_at) < datetime('now', '-45 days'))
    ORDER BY tied_capital DESC LIMIT 8
  `).map((r) => ({ ...r, tied_capital: round2(r.tied_capital) }));

  const health = get(`
    SELECT
      COALESCE(SUM(CASE WHEN stock > reorder_level THEN 1 ELSE 0 END), 0) AS healthy,
      COALESCE(SUM(CASE WHEN stock > 0 AND stock <= reorder_level THEN 1 ELSE 0 END), 0) AS low,
      COALESCE(SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END), 0) AS out
    FROM products
  `);

  const totals = get(`
    SELECT
      (SELECT COALESCE(SUM(total), 0) FROM sales) AS lifetime_revenue,
      (SELECT COALESCE(SUM(total - cost_total), 0) FROM sales) AS lifetime_profit,
      (SELECT COUNT(*) FROM sales) AS lifetime_orders,
      (SELECT COALESCE(SUM(stock * cost_price), 0) FROM products) AS stock_cost,
      (SELECT COALESCE(SUM(stock * sell_price), 0) FROM products) AS stock_retail
  `);

  res.json({
    valuation,
    monthly,
    paymentMix,
    topSellers,
    supplierSpend,
    deadStock,
    health,
    totals: {
      ...totals,
      lifetime_revenue: round2(totals.lifetime_revenue),
      lifetime_profit: round2(totals.lifetime_profit),
      stock_cost: round2(totals.stock_cost),
      stock_retail: round2(totals.stock_retail),
      avg_order: totals.lifetime_orders ? round2(totals.lifetime_revenue / totals.lifetime_orders) : 0,
    },
  });
});
