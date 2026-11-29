import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Boxes,
  Download,
  Gauge,
  RefreshCw,
  ShoppingBag,
  Truck,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { downloadCsv } from '../lib/format';
import {
  categoryTotal,
  groupPurchasesByMonth,
  mapCategoryBreakdown,
  mapHealthSeries,
  mapRevenueSeries,
  safeGrowth,
  type CategoryPoint,
} from '../lib/chart-utils';
import { Panel } from '../components/ui';
import { useToast } from '../components/Toast';
import { GlassEmptyState, GlassSkeleton, GlassToolbar } from '../components/glass/Glass';
import DashboardInventoryTab from './dashboard/DashboardInventoryTab';
import DashboardSalesTab from './dashboard/DashboardSalesTab';
import DashboardProcurementTab from './dashboard/DashboardProcurementTab';
import DashboardWarehouseTab from './dashboard/DashboardWarehouseTab';
import DashboardOverviewTab from './dashboard/DashboardOverviewTab';
import type { DashboardModel, Extras, TabId } from './dashboard/types';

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

    const model: DashboardModel = {
      data,
      kpis: data.kpis,
      period,
      categoryPoints,
      categoryTotalValue,
      healthPoints,
      healthSlices,
      healthyPct,
      revenuePoints,
      revenueGrowth,
      spark,
      salesExtras,
      salesReturns,
      salesReturnValue,
      salesReturnCount,
      purchaseData,
      purchaseSummary,
      pendingPoCount,
      pendingPoValue,
      receivedPoValue,
      procurementBars,
      procurementExtras,
      supplierRows,
      warehouseExtras,
      warehouseRows,
      transfers,
      reconciliations,
      transfersInTransit,
      reconVariance,
      extrasError,
      navigate,
      setTab,
    };

    if (tab === 'inventory') return <DashboardInventoryTab model={model} />;
    if (tab === 'sales') return <DashboardSalesTab model={model} />;
    if (tab === 'procurement') return <DashboardProcurementTab model={model} />;
    if (tab === 'warehouse') return <DashboardWarehouseTab model={model} />;
    return <DashboardOverviewTab model={model} />;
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

      <div
        key={tab}
        id="dash-panel"
        className="dashboard-panel"
        role="tabpanel"
        aria-labelledby={`dash-tab-${tab}`}
        aria-busy={loading || extrasLoading}
      >
        {body}
      </div>
    </div>
  );
}
