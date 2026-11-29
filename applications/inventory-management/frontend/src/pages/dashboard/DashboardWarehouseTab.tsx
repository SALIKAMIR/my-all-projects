import { useId } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeftRight, Boxes, Layers, Package, PackageCheck, Warehouse as WarehouseIcon } from 'lucide-react';
import { dateOnly, int, money } from '../../lib/format';
import { EmptyState, Panel } from '../../components/ui';
import MetricCard from '../../components/data-display/MetricCard';
import ProgressRing from '../../components/charts/ProgressRing';
import ChartTooltip from '../../components/charts/ChartTooltip';
import { GlassSkeleton } from '../../components/glass/Glass';
import { compactMoney, statusClass } from './shared';
import type { DashboardModel } from './types';

export default function DashboardWarehouseTab({ model }: { model: DashboardModel }) {
  const { warehouseRows, kpis, transfersInTransit, transfers, period, data, reconciliations, reconVariance, warehouseExtras, navigate } = model;
  const uid = useId().replace(/[:]/g, '');

  return (
        <div className="dash">
          <div className="kpi-grid">
            <MetricCard label="Warehouses" value={warehouseRows.length} icon={<WarehouseIcon size={14} />} note="Active locations" tone="violet" />
            <MetricCard label="Units on hand" value={kpis?.units ?? 0} icon={<Boxes size={14} />} note="Across all locations" tone="teal" />
            <MetricCard label="Stock valuation" value={kpis?.cost_value ?? 0} icon={<Layers size={14} />} format={compactMoney} note={money(kpis?.cost_value ?? 0)} tone="violet" />
            <MetricCard label="Transfers in transit" value={transfersInTransit} icon={<ArrowLeftRight size={14} />} note={`${transfers.length} transfers recorded`} tone="rose" />
            <MetricCard label="Inbound movements" value={kpis?.units_in_30d ?? 0} icon={<PackageCheck size={14} />} note={`${period} window`} tone="teal" />
            <MetricCard label="Outbound movements" value={kpis?.units_out_30d ?? 0} icon={<Package size={14} />} note={`${period} window`} tone="violet" />
          </div>

          <div className="analytics-split">
            <section className="chart-card">
              <div className="chart-head">
                <div>
                  <div className="chart-title">Seven-day stock flow</div>
                  <div className="chart-sub">Inbound and outbound movements recorded in the ledger</div>
                </div>
                <div className="chart-legend" style={{ padding: 0 }}>
                  <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--teal)' }} /> Inbound</span>
                  <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--violet)' }} /> Outbound</span>
                </div>
              </div>
              <div className="chart-body chart-canvas" style={{ height: 262 }} role="img" aria-label="Inbound and outbound stock movements for the last seven days">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weekFlow} margin={{ top: 12, right: 12, left: -8, bottom: 0 }} barCategoryGap="34%">
                    <defs>
                      <linearGradient id={`flow-in-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#58c7c8" stopOpacity={0.98} />
                        <stop offset="100%" stopColor="#238f91" stopOpacity={0.52} />
                      </linearGradient>
                      <linearGradient id={`flow-out-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#9281f3" stopOpacity={0.98} />
                        <stop offset="100%" stopColor="#6756d9" stopOpacity={0.5} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 7" vertical={false} />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={10} fontSize={10} stroke="rgba(255,255,255,0.2)" />
                    <YAxis tickLine={false} axisLine={false} width={44} fontSize={10} stroke="rgba(255,255,255,0.2)" />
                    <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<ChartTooltip format={(value) => int(value)} />} />
                    <Bar dataKey="inbound" name="Inbound" stackId="flow" fill={`url(#flow-in-${uid})`} radius={[0, 0, 5, 5]} maxBarSize={36} isAnimationActive={false} />
                    <Bar dataKey="outbound" name="Outbound" stackId="flow" fill={`url(#flow-out-${uid})`} radius={[6, 6, 0, 0]} maxBarSize={36} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <section className="chart-card">
                <div className="chart-head">
                  <div>
                    <div className="chart-title">Reconciliation health</div>
                    <div className="chart-sub">Counted versus book stock in audit sessions</div>
                  </div>
                </div>
                <div className="chart-body" style={{ display: 'flex', gap: 18, alignItems: 'center', paddingBottom: 18 }}>
                  <ProgressRing percent={reconciliations.length ? 100 : 0} label="sessions" centerValue={int(reconciliations.length)} tone="teal" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="mini-stat">
                      <div className="label">Net variance cost</div>
                      <div className="value">{money(reconVariance)}</div>
                      <div className="note">{reconciliations.length ? 'From recorded audit sessions' : 'No reconciliation sessions yet'}</div>
                    </div>
                  </div>
                </div>
              </section>

              <Panel title="Warehouse distribution" sub="Stock value by location" flush>
                {warehouseRows.length ? (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Warehouse</th>
                          <th className="num">Units</th>
                          <th className="num">Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {warehouseRows.map((row) => (
                          <tr key={row.id}>
                            <td>
                              <div className="cell-title">{row.name}</div>
                              <div className="cell-sub">{row.code} · {row.city || row.state || '—'}</div>
                            </td>
                            <td className="num">{int(row.total_units ?? 0)}</td>
                            <td className="num">{money(row.stock_value ?? 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState title="No warehouses" sub="Add a warehouse location to distribute stock." />
                )}
              </Panel>
            </div>
          </div>

          <Panel
            title="Stock transfers"
            sub="Inter-warehouse movement requests and their status"
            actions={<button className="btn sm ghost" onClick={() => navigate('/warehouses')}>Manage warehouses</button>}
            flush
          >
            {warehouseExtras ? (
              transfers.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Transfer</th>
                        <th>From</th>
                        <th>To</th>
                        <th className="num">Units</th>
                        <th>Status</th>
                        <th>Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transfers.slice(0, 8).map((transfer) => (
                        <tr key={transfer.id}>
                          <td className="mono" style={{ fontSize: 12 }}>{transfer.transfer_number}</td>
                          <td>{transfer.from_warehouse_name ?? '—'}</td>
                          <td>{transfer.to_warehouse_name ?? '—'}</td>
                          <td className="num">{int(transfer.total_qty ?? 0)}</td>
                          <td>
                            <span className={`badge ${statusClass(transfer.status)}`}>{transfer.status}</span>
                          </td>
                          <td className="muted">{dateOnly(transfer.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="No stock transfers" sub="Transfers between warehouses will appear here." />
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
