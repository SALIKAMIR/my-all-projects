import { AlertTriangle, Boxes, DollarSign, Layers, Package } from 'lucide-react';
import { int, money } from '../../lib/format';
import { EmptyState, Panel } from '../../components/ui';
import MetricCard from '../../components/data-display/MetricCard';
import BarChartCard from '../../components/charts/BarChartCard';
import DonutChartCard from '../../components/charts/DonutChartCard';
import { GlassEmptyState } from '../../components/glass/Glass';
import { compactMoney } from './shared';
import type { DashboardModel } from './types';

export default function DashboardInventoryTab({ model }: { model: DashboardModel }) {
  const { kpis, categoryPoints, healthPoints, navigate, data, categoryTotalValue } = model;

  return (
        <div className="dash">
          <div className="kpi-grid">
            <MetricCard label="Catalog SKUs" value={kpis?.products ?? 0} icon={<Boxes size={14} />} note={`${int(kpis?.units ?? 0)} units on hand`} tone="violet" />
            <MetricCard label="Stock valuation" value={kpis?.cost_value ?? 0} icon={<Layers size={14} />} format={compactMoney} note={money(kpis?.cost_value ?? 0)} tone="teal" />
            <MetricCard label="Retail value" value={kpis?.retail_value ?? 0} icon={<DollarSign size={14} />} format={compactMoney} note={`Potential margin ${money(kpis?.potential_profit ?? 0, true)}`} tone="violet" />
            <MetricCard label="Low stock" value={kpis?.low ?? 0} icon={<AlertTriangle size={14} />} note="At or below reorder level" tone="rose" />
            <MetricCard label="Out of stock" value={kpis?.out ?? 0} icon={<Package size={14} />} note="Requires replenishment" tone="rose" />
            <MetricCard label="Categories" value={kpis?.categories ?? 0} icon={<Layers size={14} />} note={`${categoryPoints.length} valuation groups`} tone="teal" />
          </div>

          <div className="analytics-split">
            <BarChartCard
              title="Inventory valuation by category"
              sub="Stock at cost, from the live catalog"
              data={categoryPoints.map((point) => ({ label: point.name, value: point.value }))}
              formatValue={(value) => money(value)}
              horizontal
              height={300}
              valueName="Stock value"
              emptyState={<GlassEmptyState title="No categorised stock" sub="Add products with a category to see the valuation split." />}
            />

            <DonutChartCard
              title="Stock health"
              sub={`${kpis?.products ?? 0} active SKUs classified by availability`}
              points={healthPoints}
              centerLabel="active SKUs"
              formatValue={(value) => int(value)}
              emptyState={<GlassEmptyState title="No catalog data" sub="Create products to assess stock health." />}
              height={212}
            />
          </div>

          <div className="analytics-split">
            <Panel
              title="Low stock & reorder requirements"
              sub="Products at or below their safety stock level"
              actions={<button className="btn sm ghost" onClick={() => navigate('/inventory')}>Open catalog</button>}
              flush
            >
              {data.lowStock.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Category</th>
                        <th className="num">On hand</th>
                        <th className="num">Reorder at</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.lowStock.map((product) => (
                        <tr key={product.id}>
                          <td>
                            <div className="cell-main">
                              <span className="avatar-emoji">{product.emoji || '📦'}</span>
                              <div>
                                <div className="cell-title">{product.name}</div>
                                <div className="cell-sub">{product.sku}</div>
                              </div>
                            </div>
                          </td>
                          <td className="muted">{product.category_name ?? 'Uncategorised'}</td>
                          <td className="num">{int(product.stock)} {product.unit}</td>
                          <td className="num">{int(product.reorder_level)}</td>
                          <td>
                            <span className={`badge ${product.stock <= 0 ? 'danger' : 'warning'}`}>
                              {product.stock <= 0 ? 'out' : 'low'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="Inventory is optimal" sub="Every active product currently meets its reorder threshold." />
              )}
            </Panel>

            <Panel
              title="Slow-moving capital"
              sub="Stock with no sale in the last 90 days"
              actions={<button className="btn sm ghost" onClick={() => navigate('/reports')}>Full report</button>}
              flush
            >
              {data.deadStock?.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th className="num">Stock</th>
                        <th className="num">Tied capital</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.deadStock.map((row) => (
                        <tr key={row.id}>
                          <td>
                            <div className="cell-title">{row.name}</div>
                            <div className="cell-sub">{row.sku}</div>
                          </td>
                          <td className="num">{int(row.stock)}</td>
                          <td className="num">{money(row.valuation)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="No slow-moving stock" sub="All stock has sold within the last 90 days." />
              )}
              <div style={{ padding: '0 16px 14px', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <span className="sub">Total dead-stock valuation</span>
                <b className="mono" style={{ fontSize: 12.5 }}>{money(kpis?.dead_stock_valuation ?? 0)}</b>
              </div>
            </Panel>
          </div>

          <Panel title="Category stock distribution" sub="Products, units and valuation share by category" flush>
            {categoryPoints.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th className="num">Products</th>
                      <th className="num">Units</th>
                      <th className="num">Stock value</th>
                      <th className="num">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categoryPoints.map((row) => (
                      <tr key={row.name}>
                        <td className="strong">{row.name}</td>
                        <td className="num">{int(row.products)}</td>
                        <td className="num">{int(row.units)}</td>
                        <td className="num">{money(row.value)}</td>
                        <td className="num">{row.percent}%</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td className="strong">Total</td>
                      <td className="num">{int(categoryPoints.reduce((sum, row) => sum + row.products, 0))}</td>
                      <td className="num">{int(categoryPoints.reduce((sum, row) => sum + row.units, 0))}</td>
                      <td className="num strong">{money(categoryTotalValue)}</td>
                      <td className="num">100%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <EmptyState title="No category data" sub="Categorise products to analyse distribution." />
            )}
          </Panel>
        </div>
  );
}
