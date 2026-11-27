import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Boxes,
  ClipboardList,
  DollarSign,
  Download,
  Gauge,
  Layers,
  Package,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  TrendingUp,
  Truck,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { dateOnly, dateTime, downloadCsv, int, money, pct, relTime } from '../lib/format';
import {
  categoryTotal,
  groupPurchasesByMonth,
  mapCategoryBreakdown,
  mapHealthSeries,
  mapRevenueSeries,
  safeGrowth,
  type CategoryPoint,
} from '../lib/chart-utils';
import { Panel, EmptyState } from '../components/ui';
import { useToast } from '../components/Toast';
import MetricCard from '../components/data-display/MetricCard';
import RevenueChart from '../components/charts/RevenueChart';
import DonutChartCard from '../components/charts/DonutChartCard';
import BarChartCard from '../components/charts/BarChartCard';
import ProgressRing from '../components/charts/ProgressRing';
import ChartTooltip from '../components/charts/ChartTooltip';
import { GlassEmptyState, GlassSkeleton, GlassToolbar } from '../components/glass/Glass';

type TabId = 'overview' | 'inventory' | 'sales' | 'procurement' | 'warehouse';

const TABS: Array<{ id: TabId; label: string; icon: typeof Boxes }> = [
  { id: 'overview', label: 'Overview', icon: Gauge },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'sales', label: 'Sales', icon: ShoppingBag },
  { id: 'procurement', label: 'Procurement', icon: Truck },
  { id: 'warehouse', label: 'Warehouse', icon: WarehouseIcon },
];

const PERIODS = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: 'thisMonth', label: 'This month' },
];

type SalesExtras = {
  kind: 'sales';
  sales: Awaited<ReturnType<typeof api.sales>>;
  returns: Awaited<ReturnType<typeof api.returns>>;
};
type ProcurementExtras = {
  kind: 'procurement';
  suppliers: Awaited<ReturnType<typeof api.suppliers>>;
};
type WarehouseExtras = {
  kind: 'warehouse';
  warehouses: Awaited<ReturnType<typeof api.warehouses>>;
  transfers: Awaited<ReturnType<typeof api.transfers>>;
  recon: Awaited<ReturnType<typeof api.reconciliationSessions>>;
};
type Extras = SalesExtras | ProcurementExtras | WarehouseExtras;

const compactMoney = (value: number) => money(value, true);
const statusClass = (status: string) => {
  const value = status.toLowerCase();
  if (['received', 'processed', 'approved', 'active', 'completed', 'connected'].includes(value)) return 'active';
  if (['pending', 'in_transit', 'requested', 'review', 'draft', 'planned', 'in_progress'].includes(value)) return 'warning';
  if (['cancelled', 'expired', 'error', 'failed', 'terminated'].includes(value)) return 'danger';
  return '';
};

export default function Dashboard() {
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>('overview');
  const [period, setPeriod] = useState<string>('30d');
  const [nonce, setNonce] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const { data, loading, error, refresh } = useApi(() => api.dashboard(period), [period, nonce]);
  const { data: purchaseData } = useApi(() => api.purchases(), [nonce]);

  const [extras, setExtras] = useState<Extras | null>(null);
  const [extrasLoading, setExtrasLoading] = useState(false);
  const [extrasError, setExtrasError] = useState<string | null>(null);

  useEffect(() => {
    if (tab === 'overview' || tab === 'inventory') return;
    let alive = true;
    setExtrasLoading(true);
    setExtrasError(null);

    const load = async (): Promise<Extras> => {
      if (tab === 'sales') {
        const [sales, returns] = await Promise.all([api.sales(200), api.returns({ limit: 100 })]);
        return { kind: 'sales', sales, returns };
      }
      if (tab === 'procurement') {
        const suppliers = await api.suppliers();
        return { kind: 'procurement', suppliers };
      }
      const [warehouses, transfers, recon] = await Promise.all([
        api.warehouses({ limit: 50 }),
        api.transfers({ limit: 50 }),
        api.reconciliationSessions(),
      ]);
      return { kind: 'warehouse', warehouses, transfers, recon };
    };

    load()
      .then((result) => {
        if (!alive) return;
        setExtras(result);
        setExtrasLoading(false);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setExtrasError(err instanceof Error ? err.message : String(err));
        setExtrasLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [tab, nonce]);

  useEffect(() => {
    if (data) setLastUpdated(new Date());
  }, [data]);

  const kpis = data?.kpis;
  const categoryPoints = useMemo(() => mapCategoryBreakdown(data?.categoryBreakdown), [data]);
  const revenuePoints = useMemo(() => mapRevenueSeries(data?.revenueSeries), [data]);
  const categoryTotalValue = categoryTotal(categoryPoints);
  const healthSlices = mapHealthSeries({
    healthy: Math.max(0, (kpis?.products ?? 0) - (kpis?.low ?? 0) - (kpis?.out ?? 0)),
    low: kpis?.low,
    out: kpis?.out,
  });
  const healthPoints: CategoryPoint[] = healthSlices.map((slice) => ({
    name: slice.label,
    value: slice.value,
    units: slice.value,
    products: slice.value,
    percent: slice.percent,
  }));
  const healthyPct = kpis?.products ? ((kpis.products - (kpis.low ?? 0) - (kpis.out ?? 0)) / kpis.products) * 100 : 0;
  const revenueGrowth = safeGrowth(kpis?.revenue_30d ?? 0, kpis?.revenue_prev ?? 0);
  const spark = revenuePoints.map((point) => point.revenue);

  const purchaseSummary = purchaseData?.summary;
  const pendingPoCount = Number(purchaseSummary?.pending ?? 0);
  const pendingPoValue = Number(purchaseSummary?.pending_value ?? 0);
  const receivedPoValue = Number(purchaseSummary?.received_value ?? 0);

  const procurementPoints = useMemo(() => groupPurchasesByMonth(purchaseData?.items), [purchaseData]);
  const procurementBars = procurementPoints.map((point) => ({ label: point.label, value: point.received + point.pending }));

  const salesExtras = extras?.kind === 'sales' ? extras : null;
  const procurementExtras = extras?.kind === 'procurement' ? extras : null;
  const warehouseExtras = extras?.kind === 'warehouse' ? extras : null;

  const salesReturns = salesExtras?.returns;
  const salesReturnValue = (salesReturns?.items ?? []).reduce((sum, row) => sum + Number(row.total_amount ?? 0), 0);
  const salesReturnCount = Number(salesReturns?.summary?.total ?? 0);

  const supplierRows = [...(procurementExtras?.suppliers.items ?? [])]
    .sort((a, b) => Number(b.spend ?? 0) - Number(a.spend ?? 0))
    .slice(0, 6);

  const warehouseRows = warehouseExtras?.warehouses.items ?? [];
  const transfers = warehouseExtras?.transfers.items ?? [];
  const reconciliations = warehouseExtras?.recon.items ?? [];
  const transfersInTransit = transfers.filter((row) => row.status === 'in_transit').length;
  const reconVariance = reconciliations.reduce((sum, row) => sum + Number(row.total_variance_cost ?? 0), 0);

  const handleRefresh = () => {
    refresh();
    setNonce((value) => value + 1);
  };

  const handleExport = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (tab === 'inventory') {
      downloadCsv(`essenziat-inventory-analytics-${today}.csv`, [
        ['Category', 'Products', 'Units', 'Stock value (INR)', 'Share of valuation (%)'],
        ...categoryPoints.map((row) => [row.name, row.products, row.units, row.value, row.percent]),
      ]);
    } else if (tab === 'sales') {
      downloadCsv(`essenziat-sales-analytics-${today}.csv`, [
        ['Product', 'SKU', 'Units sold', 'Revenue (INR)'],
        ...(data?.topProducts ?? []).map((row) => [row.name, row.sku, row.units, row.revenue]),
      ]);
    } else if (tab === 'procurement') {
      downloadCsv(`essenziat-procurement-${today}.csv`, [
        ['PO number', 'Supplier', 'Status', 'Total (INR)', 'Created'],
        ...(purchaseData?.items ?? []).map((row) => [row.po_number, row.supplier_name ?? '', row.status, row.total, row.created_at]),
      ]);
    } else if (tab === 'warehouse') {
      downloadCsv(`essenziat-warehouse-analytics-${today}.csv`, [
        ['Warehouse', 'Code', 'Units', 'Stock value (INR)'],
        ...warehouseRows.map((row) => [row.name, row.code, row.total_units ?? 0, row.stock_value ?? 0]),
      ]);
    } else {
      downloadCsv(`essenziat-executive-kpis-${today}.csv`, [
        ['Metric', 'Value', 'Period'],
        ['Inventory valuation', kpis?.cost_value ?? 0, 'current'],
        ['Period revenue', kpis?.revenue_30d ?? 0, period],
        ['Period gross profit', kpis?.profit_30d ?? 0, period],
        ['Active products', kpis?.products ?? 0, 'current'],
        ['Low stock items', kpis?.low ?? 0, 'current'],
        ['Out of stock items', kpis?.out ?? 0, 'current'],
        ['Purchase orders pending', pendingPoCount, 'current'],
      ]);
    }
    toast.show('Dashboard view exported as CSV.', 'info');
  };

  const body = (() => {
    if (loading && !data) {
      return (
        <div className="dash" aria-busy="true">
          <GlassSkeleton rows={1} height={78} />
          <GlassSkeleton rows={2} height={108} />
          <GlassSkeleton rows={2} height={240} />
        </div>
      );
    }
    if (error && !data) {
      return (
        <Panel title="Dashboard unavailable">
          <GlassEmptyState
            icon={<AlertTriangle size={20} />}
            title="Could not load business intelligence"
            sub={error}
            action={
              <button type="button" className="btn sm primary" onClick={handleRefresh}>
                <RefreshCw size={13} /> Retry
              </button>
            }
          />
        </Panel>
      );
    }
    if (!data) return null;

    if (tab === 'inventory') {
      return (
        <div className="dash tab-enter">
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

    if (tab === 'sales') {
      return (
        <div className="dash tab-enter">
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

    if (tab === 'procurement') {
      return (
        <div className="dash tab-enter">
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

    if (tab === 'warehouse') {
      return (
        <div className="dash tab-enter">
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
                  <BarChart data={data.weekFlow} margin={{ top: 10, right: 10, left: -8, bottom: 0 }} barCategoryGap="32%">
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="4 6" vertical={false} />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={9} fontSize={10} stroke="rgba(255,255,255,0.22)" />
                    <YAxis tickLine={false} axisLine={false} width={44} fontSize={10} stroke="rgba(255,255,255,0.22)" />
                    <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<ChartTooltip format={(value) => int(value)} />} />
                    <Bar dataKey="inbound" name="Inbound" stackId="flow" fill="#238f91" isAnimationActive={false} />
                    <Bar dataKey="outbound" name="Outbound" stackId="flow" fill="#6756d9" radius={[5, 5, 0, 0]} isAnimationActive={false} />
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

    return (
      <div className="dash tab-enter">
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
  })();

  return (
    <div className="dash">
      <header className="dash-header">
        <div className="dash-heading">
          <span className="dash-eyebrow">
            <span className="dot" aria-hidden="true" /> Executive intelligence
          </span>
          <h2 className="dash-title">Executive Dashboard</h2>
          <p className="dash-sub">
            Live valuation, sales, procurement and warehouse intelligence from the local ESSENZIAT database.
          </p>
          <div className="dash-meta">
            <span>{lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : 'Connecting…'}</span>
            <span aria-hidden="true">·</span>
            <span>{period === '30d' ? 'Last 30 days' : period === '7d' ? 'Last 7 days' : period === 'thisMonth' ? 'This month' : 'Today'}</span>
            {loading ? <span className="spin" style={{ display: 'inline-flex' }} aria-label="Refreshing"><RefreshCw size={11} /></span> : null}
          </div>
        </div>

        <GlassToolbar className="dash-controls">
          <div className="segmented" role="group" aria-label="Reporting period">
            {PERIODS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`seg ${period === option.id ? 'active' : ''}`}
                aria-pressed={period === option.id}
                onClick={() => setPeriod(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn sm" onClick={handleExport}>
            <Download size={13} /> Export view
          </button>
          <button type="button" className="btn sm" onClick={handleRefresh} disabled={loading}>
            <RefreshCw size={13} className={loading ? 'spin' : ''} /> Refresh
          </button>
        </GlassToolbar>
      </header>

      <div className="view-tabs" role="tablist" aria-label="Dashboard views">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`dash-tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-label={item.label}
              aria-controls="dash-panel"
              tabIndex={tab === item.id ? 0 : -1}
              className={`view-tab ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                event.preventDefault();
                const index = TABS.findIndex((entry) => entry.id === tab);
                const next = event.key === 'ArrowRight' ? (index + 1) % TABS.length : (index - 1 + TABS.length) % TABS.length;
                setTab(TABS[next].id);
                document.getElementById(`dash-tab-${TABS[next].id}`)?.focus();
              }}
            >
              <Icon size={13} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {error && data ? (
        <div className="exception-banner">
          <div className="exception-copy">
            <div className="exception-icon"><AlertTriangle size={15} /></div>
            <div>
              <div className="exception-title">Refresh failed</div>
              <div className="exception-sub">{error}. Showing the last successful dataset.</div>
            </div>
          </div>
          <button type="button" className="btn sm" onClick={handleRefresh}>Retry</button>
        </div>
      ) : null}

      <div id="dash-panel" role="tabpanel" aria-labelledby={`dash-tab-${tab}`} aria-busy={loading || extrasLoading}>
        {body}
      </div>
    </div>
  );
}
