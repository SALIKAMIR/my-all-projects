import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  ClipboardList,
  DollarSign,
  Layers,
  ShieldAlert,
  TrendingUp,
  Truck,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { int, money, pct, relTime } from '../../lib/format';
import { EmptyState, Panel } from '../../components/ui';
import MetricCard from '../../components/data-display/MetricCard';
import RevenueChart from '../../components/charts/RevenueChart';
import DonutChartCard from '../../components/charts/DonutChartCard';
import ProgressRing from '../../components/charts/ProgressRing';
import { GlassEmptyState } from '../../components/glass/Glass';
import { compactMoney } from './shared';
import type { DashboardModel } from './types';

export default function DashboardOverviewTab({ model }: { model: DashboardModel }) {
  const { kpis, revenueGrowth, spark, pendingPoCount, pendingPoValue, setTab, navigate, revenuePoints, data, healthSlices, healthyPct, period, categoryPoints } = model;

  return (
    <div className="dash">
        <div className="kpi-grid">
          <MetricCard
            label="Inventory valuation"
            value={kpis?.cost_value ?? 0}
            icon={<Layers size={14} />}
            format={compactMoney}
            note={money(kpis?.cost_value ?? 0)}
            tone="violet"
            tooltip="Stock on hand at cost price"
          />
          <MetricCard
            label="Period revenue"
            value={kpis?.revenue_30d ?? 0}
            icon={<DollarSign size={14} />}
            format={compactMoney}
            note={`${int(kpis?.orders_30d ?? 0)} closed orders`}
            delta={revenueGrowth}
            spark={spark}
            tone="teal"
            tooltip="Realised sales in the selected period"
          />
          <MetricCard
            label="Gross profit"
            value={kpis?.profit_30d ?? 0}
            icon={<TrendingUp size={14} />}
            format={compactMoney}
            note={`Margin ${pct(kpis?.margin_pct ?? 0)}`}
            tone="teal"
          />
          <MetricCard
            label="Active products"
            value={kpis?.products ?? 0}
            icon={<Boxes size={14} />}
            note={`${int(kpis?.units ?? 0)} units in stock`}
            tone="violet"
          />
          <MetricCard
            label="Low stock items"
            value={kpis?.low ?? 0}
            icon={<AlertTriangle size={14} />}
            note={`${int(kpis?.out ?? 0)} out of stock`}
            tone="rose"
          />
          <MetricCard
            label="Pending POs"
            value={pendingPoCount}
            icon={<ClipboardList size={14} />}
            note={money(pendingPoValue, true)}
            tone="rose"
          />
        </div>

        <div className="exception-banner">
          <div className="exception-copy">
            <div className="exception-icon" aria-hidden="true">
              <ShieldAlert size={16} />
            </div>
            <div>
              <div className="exception-title">Operational exception monitor</div>
              <div className="exception-sub">
                {int(kpis?.low ?? 0)} reorder risks · {int(kpis?.pending_receiving_count ?? 0)} pending receipts ·{' '}
                {int(kpis?.pending_transfers_count ?? 0)} transfers in transit · {money(kpis?.dead_stock_valuation ?? 0, true)} slow-moving capital
              </div>
            </div>
          </div>
          <div className="exception-actions">
            <button type="button" className="btn sm" onClick={() => setTab('procurement')}>
              <Truck size={13} /> Procurement
            </button>
            <button type="button" className="btn sm" onClick={() => setTab('warehouse')}>
              <WarehouseIcon size={13} /> Warehouse
            </button>
            <button type="button" className="btn sm primary" onClick={() => navigate('/inventory')}>
              Review critical SKUs <ArrowRight size={13} />
            </button>
          </div>
        </div>

        <div className="analytics-split">
          <section className="chart-card">
            <div className="chart-head">
              <div>
                <div className="chart-title">Revenue & gross profit</div>
                <div className="chart-sub">Monthly realised sales and margin · last 8 months</div>
              </div>
              <div className="chart-legend" style={{ padding: 0 }}>
                <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--violet)' }} /> Revenue</span>
                <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--teal)' }} /> Profit</span>
              </div>
            </div>
            {revenuePoints.some((point) => point.revenue > 0) ? (
              <div className="chart-body" role="img" aria-label="Monthly revenue and gross profit">
                <RevenueChart data={revenuePoints} formatValue={(value) => money(value)} />
              </div>
            ) : (
              <div className="chart-empty">
                <GlassEmptyState title="No sales history" sub="Record sales to build the revenue and profit trend." />
              </div>
            )}
          </section>

          <DonutChartCard
            title="Inventory valuation"
            sub="Capital distribution by category"
            points={categoryPoints}
            centerLabel="total at cost"
            formatValue={(value) => money(value, true)}
            actions={<button className="btn sm ghost" onClick={() => setTab('inventory')}>Details</button>}
            emptyState={<GlassEmptyState title="No stock valuation" sub="Add catalog stock to see the category breakdown." />}
          />
        </div>

        <div className="analytics-split">
          <Panel
            title="Low stock & reorder requirements"
            sub="Immediate replenishment risks from the live catalog"
            actions={<button className="btn sm ghost" onClick={() => navigate('/inventory')}>Catalog</button>}
            flush
          >
            {data.lowStock.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th className="num">On hand</th>
                      <th className="num">Reorder at</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.lowStock.slice(0, 6).map((product) => (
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
              <EmptyState title="Inventory is optimal" sub="No products are currently below their reorder threshold." />
            )}
          </Panel>

          <Panel
            title="Operational ledger"
            sub="Latest recorded activity"
            actions={<button className="btn sm ghost" onClick={() => navigate('/movements')}>All movements</button>}
          >
            {data.recentActivity.length ? (
              <div>
                {data.recentActivity.slice(0, 6).map((activity) => (
                  <div key={activity.id} className="activity-item">
                    <div className="activity-dot" aria-hidden="true">
                      <Boxes size={13} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="activity-text">{activity.details}</div>
                      <div className="activity-time">{relTime(activity.created_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No activity recorded" sub="Operational events will appear here." />
            )}
          </Panel>
        </div>

        <div className="analytics-split">
          <Panel title="Category performance" sub="Products, units and valuation share" flush>
            {categoryPoints.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th className="num">SKUs</th>
                      <th className="num">Units</th>
                      <th className="num">Valuation</th>
                      <th className="num">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categoryPoints.slice(0, 6).map((row) => (
                      <tr key={row.name}>
                        <td className="strong">{row.name}</td>
                        <td className="num">{int(row.products)}</td>
                        <td className="num">{int(row.units)}</td>
                        <td className="num">{money(row.value)}</td>
                        <td className="num">{row.percent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No categories" sub="Categorise products to analyse stock distribution." />
            )}
          </Panel>

          <Panel title="Stock health" sub="Availability across the active catalog" flush>
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 18 }}>
              <ProgressRing percent={healthyPct} label="healthy" tone="teal" centerValue={`${Math.round(healthyPct)}%`} />
              <div className="legend-list">
                {healthSlices.map((slice) => (
                  <div className="legend-row" key={slice.key}>
                    <span
                      className="legend-swatch"
                      style={{ background: slice.key === 'healthy' ? 'var(--teal)' : slice.key === 'low' ? 'var(--violet)' : 'var(--rose)' }}
                    />
                    <span>{slice.label}</span>
                    <span className="sub">{slice.percent}%</span>
                    <span className="val">{int(slice.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </div>

        <Panel
          title="Top selling products"
          sub={`Revenue leaders in the selected period (${period})`}
          actions={<button className="btn sm ghost" onClick={() => setTab('sales')}>Sales analytics</button>}
          flush
        >
          {data.topProducts.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="num">Units</th>
                    <th className="num">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topProducts.map((product) => (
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
                      <td className="num">{int(product.units)}</td>
                      <td className="num">{money(product.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No product sales in this period" sub="Choose a longer date range to see sellers." />
          )}
        </Panel>
      </div>
  );
}
