import { ClipboardList, DollarSign, Package, PackageCheck, TrendingUp, Truck } from 'lucide-react';
import { dateOnly, int, money } from '../../lib/format';
import { EmptyState, Panel } from '../../components/ui';
import MetricCard from '../../components/data-display/MetricCard';
import BarChartCard from '../../components/charts/BarChartCard';
import { GlassEmptyState, GlassSkeleton } from '../../components/glass/Glass';
import { compactMoney, statusClass } from './shared';
import type { DashboardModel } from './types';

export default function DashboardProcurementTab({ model }: { model: DashboardModel }) {
  const { pendingPoCount, pendingPoValue, receivedPoValue, purchaseSummary, procurementExtras, period, kpis, procurementBars, purchaseData, supplierRows } = model;

  return (
        <div className="dash">
          <div className="kpi-grid">
            <MetricCard label="Pending POs" value={pendingPoCount} icon={<ClipboardList size={14} />} note={`${money(pendingPoValue, true)} committed`} tone="rose" />
            <MetricCard label="Pending order value" value={pendingPoValue} icon={<DollarSign size={14} />} format={compactMoney} note={money(pendingPoValue)} tone="violet" />
            <MetricCard label="Received purchase value" value={receivedPoValue} icon={<PackageCheck size={14} />} format={compactMoney} note={`${int(purchaseSummary?.total ?? 0)} orders tracked`} tone="teal" />
            <MetricCard label="Supplier partners" value={procurementExtras?.suppliers.items.length ?? 0} icon={<Truck size={14} />} note="Active supplier directory" tone="violet" />
            <MetricCard label="Purchase spend in period" value={kpis?.purchases_spend ?? 0} icon={<TrendingUp size={14} />} format={compactMoney} note={`${period} window`} tone="teal" />
            <MetricCard label="Units received in period" value={kpis?.units_in_30d ?? 0} icon={<Package size={14} />} note={`${int(kpis?.units_out_30d ?? 0)} units issued`} tone="violet" />
          </div>

          <div className="analytics-split">
            <BarChartCard
              title="Purchase order flow"
              sub="Order value by month, received versus pending"
              data={procurementBars}
              formatValue={(value) => money(value)}
              height={280}
              valueName="PO value"
              emptyState={<GlassEmptyState title="No purchase orders" sub="Create a purchase order to track procurement." />}
            />

            <Panel title="Outstanding purchase orders" sub="Awaiting receipt into stock" flush>
              {pendingPoCount ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>PO</th>
                        <th>Supplier</th>
                        <th className="num">Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(purchaseData?.items ?? [])
                        .filter((order) => order.status === 'pending')
                        .slice(0, 7)
                        .map((order) => (
                          <tr key={order.id}>
                            <td className="mono" style={{ fontSize: 12 }}>{order.po_number}</td>
                            <td>{order.supplier_name ?? '—'}</td>
                            <td className="num">{money(order.total)}</td>
                            <td>
                              <span className="badge warning">pending</span>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="No pending receipts" sub="Every purchase order has been received or cancelled." />
              )}
            </Panel>
          </div>

          <div className="analytics-split">
            <Panel title="Purchase order directory" sub="Latest orders across all statuses" flush>
              {(purchaseData?.items ?? []).length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>PO number</th>
                        <th>Supplier</th>
                        <th className="num">Units</th>
                        <th className="num">Total</th>
                        <th>Status</th>
                        <th>Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(purchaseData?.items ?? []).slice(0, 10).map((order) => (
                        <tr key={order.id}>
                          <td className="mono" style={{ fontSize: 12 }}>{order.po_number}</td>
                          <td>{order.supplier_name ?? '—'}</td>
                          <td className="num">{int(order.units ?? 0)}</td>
                          <td className="num">{money(order.total)}</td>
                          <td>
                            <span className={`badge ${statusClass(order.status)}`}>{order.status}</span>
                          </td>
                          <td className="muted">{dateOnly(order.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="No purchase orders" sub="Draft a purchase order from Procurement." />
              )}
            </Panel>

            <Panel title="Supplier exposure" sub="Received spend by supplier" flush>
              {procurementExtras ? (
                supplierRows.length ? (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Supplier</th>
                          <th className="num">Orders</th>
                          <th className="num">Spend</th>
                        </tr>
                      </thead>
                      <tbody>
                        {supplierRows.map((supplier) => (
                          <tr key={supplier.id}>
                            <td>
                              <div className="cell-title">{supplier.name}</div>
                              <div className="cell-sub">{supplier.state || 'India'}</div>
                            </td>
                            <td className="num">{int(supplier.order_count ?? 0)}</td>
                            <td className="num">{money(supplier.spend ?? 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState title="No suppliers" sub="Add suppliers to track procurement exposure." />
                )
              ) : (
                <div style={{ padding: 16 }}>
                  <GlassSkeleton rows={4} height={38} />
                </div>
              )}
            </Panel>
          </div>
        </div>
  );
}
