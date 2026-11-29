import { DollarSign, Gauge, RotateCcw, ShoppingBag, TrendingUp } from 'lucide-react';
import { dateOnly, dateTime, int, money, pct } from '../../lib/format';
import { EmptyState, Panel } from '../../components/ui';
import MetricCard from '../../components/data-display/MetricCard';
import RevenueChart from '../../components/charts/RevenueChart';
import BarChartCard from '../../components/charts/BarChartCard';
import { GlassEmptyState, GlassSkeleton } from '../../components/glass/Glass';
import { compactMoney, statusClass } from './shared';
import type { DashboardModel } from './types';

export default function DashboardSalesTab({ model }: { model: DashboardModel }) {
  const { kpis, revenueGrowth, spark, salesReturnCount, salesExtras, salesReturnValue, revenuePoints, period, data, salesReturns, navigate, extrasError } = model;

  return (
        <div className="dash">
          <div className="kpi-grid">
            <MetricCard label="Period revenue" value={kpis?.revenue_30d ?? 0} icon={<DollarSign size={14} />} format={compactMoney} note={money(kpis?.revenue_30d ?? 0)} delta={revenueGrowth} spark={spark} tone="violet" />
            <MetricCard label="Closed orders" value={kpis?.orders_30d ?? 0} icon={<ShoppingBag size={14} />} note={`${int(kpis?.units_out_30d ?? 0)} units sold`} tone="teal" />
            <MetricCard label="Average order value" value={kpis?.avg_order ?? 0} icon={<Gauge size={14} />} format={compactMoney} note={money(kpis?.avg_order ?? 0)} tone="violet" />
            <MetricCard label="Gross profit" value={kpis?.profit_30d ?? 0} icon={<TrendingUp size={14} />} format={compactMoney} note={`Margin ${pct(kpis?.margin_pct ?? 0)}`} tone="teal" />
            <MetricCard label="Sales returns" value={salesReturnCount} icon={<RotateCcw size={14} />} note={salesExtras ? `${money(salesReturnValue, true)} returned value` : 'Loading…'} tone="rose" />
            <MetricCard label="Net after expenses" value={kpis?.net_profit ?? 0} icon={<TrendingUp size={14} />} format={compactMoney} note={`Expenses ${money(kpis?.expenses ?? 0, true)}`} tone="violet" />
          </div>

          <section className="chart-card">
            <div className="chart-head">
              <div>
                <div className="chart-title">Revenue & gross profit</div>
                <div className="chart-sub">Monthly realised sales from recorded orders · last 8 months</div>
              </div>
              <span className="chip">margin <b>{pct(kpis?.margin_pct ?? 0)}</b></span>
            </div>
            {revenuePoints.some((point) => point.revenue > 0) ? (
              <div className="chart-body" role="img" aria-label="Monthly revenue and gross profit trend">
                <RevenueChart data={revenuePoints} formatValue={(value) => money(value)} showCost />
              </div>
            ) : (
              <div className="chart-empty">
                <GlassEmptyState title="No sales recorded" sub="Record a sale in Point of Sale to build the revenue trend." />
              </div>
            )}
          </section>

          <div className="analytics-split">
            <BarChartCard
              title="Top products by revenue"
              sub={`Best sellers in the selected period (${period})`}
              data={data.topProducts.map((product) => ({ label: product.name, value: product.revenue }))}
              formatValue={(value) => money(value)}
              horizontal
              height={286}
              valueName="Revenue"
              emptyState={<GlassEmptyState title="No product sales in this period" sub="Choose a wider period or record a sale." />}
            />

            <Panel title="Return & refund exposure" sub="Recorded sales returns and their status" flush>
              {salesExtras ? (
                salesReturns?.items.length ? (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Return</th>
                          <th>Customer</th>
                          <th className="num">Value</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {salesReturns.items.slice(0, 6).map((row) => (
                          <tr key={row.id}>
                            <td>
                              <div className="cell-title">{row.return_number}</div>
                              <div className="cell-sub">{dateOnly(row.created_at)}</div>
                            </td>
                            <td className="muted">{row.customer_name || 'Walk-in'}</td>
                            <td className="num">{money(row.total_amount ?? 0)}</td>
                            <td>
                              <span className={`badge ${statusClass(row.status)}`}>{row.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState title="No returns recorded" sub="There are no sales returns in the ledger." />
                )
              ) : (
                <div style={{ padding: 16 }}>
                  <GlassSkeleton rows={3} height={38} />
                </div>
              )}
            </Panel>
          </div>

          <Panel
            title="Latest orders"
            sub="Real transactions recorded through Point of Sale"
            actions={<button className="btn sm ghost" onClick={() => navigate('/pos')}>Open POS</button>}
            flush
          >
            {extrasError ? (
              <EmptyState title="Orders unavailable" sub={extrasError} />
            ) : salesExtras ? (
              salesExtras.sales.items.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Order</th>
                        <th>Customer</th>
                        <th>Payment</th>
                        <th className="num">Lines</th>
                        <th className="num">Total</th>
                        <th>Recorded</th>
                      </tr>
                    </thead>
                    <tbody>
                      {salesExtras.sales.items.slice(0, 8).map((sale) => (
                        <tr key={sale.id}>
                          <td className="mono" style={{ fontSize: 12 }}>{sale.order_number}</td>
                          <td>{sale.customer_name || 'Walk-in'}</td>
                          <td className="muted" style={{ textTransform: 'capitalize' }}>{sale.payment_method || '—'}</td>
                          <td className="num">{int(sale.line_count ?? 0)}</td>
                          <td className="num strong">{money(sale.total)}</td>
                          <td className="muted">{dateTime(sale.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="No orders yet" sub="Sales recorded in Point of Sale will appear here." />
              )
            ) : (
              <div style={{ padding: 16 }}>
                <GlassSkeleton rows={4} height={38} />
              </div>
            )}
          </Panel>
        </div>
  );
}
