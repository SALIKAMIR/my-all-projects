import { useState, useEffect } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Skeleton, Select } from '../components/ui';
import { webConfig } from '../env';

export function Reports() {
  const [loading, setLoading] = useState(true);
  const [sales, setSales] = useState<any>(null);
  const [byOutlet, setByOutlet] = useState<any[]>([]);
  const [byPaymentMethod, setByPaymentMethod] = useState<any[]>([]);
  const [topItems, setTopItems] = useState<any[]>([]);
  const [ordersAnalytics, setOrdersAnalytics] = useState<any>(null);
  const [inventoryValuation, setInventoryValuation] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState('30');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const apiUrl = webConfig.apiUrl;

  const buildDateParams = () => {
    const p = new URLSearchParams();
    if (dateRange && dateRange !== 'custom') {
      const days = parseInt(dateRange, 10);
      const to = new Date();
      const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
      p.set('from', from.toISOString());
      p.set('to', to.toISOString());
    } else {
      if (dateFrom) p.set('from', new Date(dateFrom).toISOString());
      if (dateTo) p.set('to', new Date(dateTo).toISOString());
    }
    return p;
  };

  const loadReports = async () => {
    setLoading(true);
    const params = buildDateParams();
    try {
      const [salesRes, outletRes, paymentRes, topRes, analyticsRes, invRes] = await Promise.all([
        fetch(`${apiUrl}/reports/sales/summary?${params.toString()}`),
        fetch(`${apiUrl}/reports/sales/by-outlet?${params.toString()}`),
        fetch(`${apiUrl}/reports/sales/by-payment-method?${params.toString()}`),
        fetch(`${apiUrl}/reports/top-items?${params.toString()}`),
        fetch(`${apiUrl}/reports/orders/analytics?${params.toString()}`),
        fetch(`${apiUrl}/reports/inventory/valuation?${params.toString()}`),
      ]);
      const s = salesRes.ok ? await salesRes.json() : {};
      const o = outletRes.ok ? await outletRes.json() : { items: [] };
      const pm = paymentRes.ok ? await paymentRes.json() : { items: [] };
      const t = topRes.ok ? await topRes.json() : { items: [] };
      const a = analyticsRes.ok ? await analyticsRes.json() : {};
      const inv = invRes.ok ? await invRes.json() : { grand_total: 0, items: [] };
      if (!salesRes.ok || !outletRes.ok || !paymentRes.ok || !topRes.ok || !analyticsRes.ok || !invRes.ok) {
        setError('Some report data could not be loaded.');
      }
      setSales(s);
      setByOutlet(o.items || []);
      setByPaymentMethod(pm.items || []);
      setTopItems(t.items || []);
      setOrdersAnalytics(a);
      setInventoryValuation(inv);
    } catch {
      setError('Failed to load reports.');
    }
    setLoading(false);
  };

  useEffect(() => {
    const t = setTimeout(() => loadReports(), 300);
    return () => clearTimeout(t);
  }, [dateRange, dateFrom, dateTo]);

  if (loading && !sales) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Card key={i} className="p-4"><Skeleton className="h-4 w-24 mb-2" /><Skeleton className="h-8 w-28" /></Card>)}
        </div>
        <Card><Skeleton className="h-48 w-full" /></Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Reports</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Business intelligence, analytics and exports.</p>
        </div>
        <div className="flex gap-2">
          <Select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            options={[
              { value: '7', label: 'Last 7 days' },
              { value: '30', label: 'Last 30 days' },
              { value: '90', label: 'Last 90 days' },
              { value: 'custom', label: 'Custom range' },
            ]}
            className="w-40"
          />
          {dateRange === 'custom' && (
            <>
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="rounded-md border border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)] px-3 py-2 text-sm text-[var(--color-esenziat-text)]" />
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="rounded-md border border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)] px-3 py-2 text-sm text-[var(--color-esenziat-text)]" />
            </>
          )}
          <Button variant="secondary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
            Export CSV
          </Button>
        </div>
      </div>

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      {/* KPI cards */}
      {sales && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <div className="text-sm text-[var(--color-esenziat-text-muted)]">Gross Sales</div>
            <div className="mt-1 text-2xl font-semibold text-[var(--color-esenziat-text)]">₹{Number(sales.gross_sales || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
          </Card>
          <Card>
            <div className="text-sm text-[var(--color-esenziat-text-muted)]">Discounts</div>
            <div className="mt-1 text-2xl font-semibold text-[var(--color-esenziat-warn)]">-₹{Number(sales.total_discounts || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
          </Card>
          <Card>
            <div className="text-sm text-[var(--color-esenziat-text-muted)]">Tax</div>
            <div className="mt-1 text-2xl font-semibold text-[var(--color-esenziat-text-muted)]">₹{Number(sales.total_tax || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
          </Card>
          <Card>
            <div className="text-sm text-[var(--color-esenziat-text-muted)]">Net Sales</div>
            <div className="mt-1 text-2xl font-semibold text-[var(--color-essenziat-accent)]">₹{Number(sales.net_sales || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
          </Card>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Revenue by outlet */}
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Revenue by Outlet</h2>
          {byOutlet.length === 0 ? (
            <div className="py-6 text-center text-sm text-[var(--color-esenziat-text-muted)]">No outlet data for this period.</div>
          ) : (
            <Table className="max-w-md">
              <TableHead>
                <tr>
                  <TableHeadCell className="font-normal uppercase text-[10px]">Outlet</TableHeadCell>
                  <TableHeadCell className="font-normal uppercase text-[10px]">Sales</TableHeadCell>
                  <TableHeadCell className="font-normal uppercase text-[10px]">Orders</TableHeadCell>
                  <TableHeadCell className="font-normal uppercase text-[10px]">AOV</TableHeadCell>
                </tr>
              </TableHead>
              <TableBody>
                {byOutlet.map((o) => (
                  <tr key={o.branch_id}>
                    <TableCell className="text-sm">#{o.branch_id.slice(-4).toUpperCase()}</TableCell>
                    <TableCell className="font-mono text-sm">₹{Number(o.total_sales || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</TableCell>
                    <TableCell className="text-center text-[var(--color-esenziat-text-muted)]">{o.order_count || 0}</TableCell>
                    <TableCell className="text-right text-[var(--color-esenziat-text-muted)]">₹{Number(o.avg_order_value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</TableCell>
                  </tr>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>

        {/* Revenue by payment method */}
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Revenue by Payment Method</h2>
          {byPaymentMethod.length === 0 ? (
            <div className="py-6 text-center text-sm text-[var(--color-esenziat-text-muted)]">No payment data for this period.</div>
          ) : (
            <Table className="max-w-md">
              <TableHead>
                <tr>
                  <TableHeadCell className="font-normal uppercase text-[10px]">Method</TableHeadCell>
                  <TableHeadCell className="font-normal uppercase text-[10px]">Amount</TableHeadCell>
                  <TableHeadCell className="font-normal uppercase text-[10px]">Count</TableHeadCell>
                </tr>
              </TableHead>
              <TableBody>
                {byPaymentMethod.map((pm) => (
                  <tr key={pm.method}>
                    <TableCell className="text-sm capitalize">{pm.method?.replace('_', ' ') || '—'}</TableCell>
                    <TableCell className="font-mono text-sm">₹{Number(pm.total || 0).toLocaleString('en-In', { maximumFractionDigits: 0 })}</TableCell>
                    <TableCell className="text-center text-[var(--color-esenziat-text-muted)]">{pm.count || 0}</TableCell>
                  </tr>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Top items */}
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Best-Selling Items</h2>
          {topItems.length === 0 ? (
            <div className="py-6 text-center text-sm text-[var(--color-esenziat-text-muted)]">No item data for this period.</div>
          ) : (
            <Table className="max-w-md">
              <TableHead>
                <tr>
                  <TableHeadCell className="font-normal uppercase text-[10px]">#</TableHeadCell>
                  <TableHeadCell className="font-normal uppercase text-[10px]">Item</TableHeadCell>
                  <TableHeadCell className="font-normal uppercase text-[10px]">Sold</TableHeadCell>
                  <TableHeadCell className="font-normal uppercase text-[10px]">Sales</TableHeadCell>
                </tr>
              </TableHead>
              <TableBody>
                {topItems.map((item, idx) => (
                  <tr key={item.menu_item_id}>
                    <TableCell className="text-center text-[var(--color-esenziat-text-muted)] text-xs font-mono">{idx + 1}</TableCell>
                    <TableCell className="text-sm">{item.name || `#${item.menu_item_id.slice(-4).toUpperCase()}`}</TableCell>
                    <TableCell className="text-center text-[var(--color-esenziat-text-muted)]">{item.quantity_sold || 0}</TableCell>
                    <TableCell className="font-mono text-sm">₹{Number(item.total_sales || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</TableCell>
                  </tr>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>

        {/* Orders analytics */}
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Order Analytics</h2>
          {ordersAnalytics ? (
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-sm text-[var(--color-esenziat-text-muted)]">Total Orders</span>
                <span className="text-sm font-medium text-[var(--color-esenziat-text)]">{ordersAnalytics.total_orders || 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-[var(--color-esenziat-text-muted)]">Average Order Value</span>
                <span className="text-sm font-medium text-[var(--color-esenziat-text)]">₹{Number(ordersAnalytics.average_order_value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-[var(--color-esenziat-text-muted)]">Peak Hour</span>
                <span className="text-sm font-medium text-[var(--color-esenziat-text)]">{ordersAnalytics.peak_hour != null ? `${String(ordersAnalytics.peak_hour).padStart(2, '0')}:00` : '—'} ({ordersAnalytics.peak_hour_order_count || 0} orders)</span>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center text-sm text-[var(--color-esenziat-text-muted)]">No order data for this period.</div>
          )}
        </Card>
      </div>

      {/* Inventory valuation */}
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-esenziat-text)]">Inventory Valuation</h2>
          <span className="text-lg font-semibold text-[var(--color-essenziat-accent)]">₹{Number(inventoryValuation?.grand_total || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
        </div>
        {inventoryValuation?.items?.length === 0 ? (
          <div className="py-6 text-center text-sm text-[var(--color-esenziat-text-muted)]">No inventory value data for this period.</div>
        ) : (
          <Table className="max-w-2xl">
            <TableHead>
              <tr>
                <TableHeadCell className="font-normal uppercase text-[10px]">Item</TableHeadCell>
                <TableHeadCell className="font-normal uppercase text-[10px]">Qty</TableHeadCell>
                <TableHeadCell className="font-normal uppercase text-[10px]">Unit Cost</TableHeadCell>
                <TableHeadCell className="font-normal uppercase text-[10px]">Value</TableHeadCell>
              </tr>
            </TableHead>
            <TableBody>
              {inventoryValuation.items.map((item: any) => (
                <tr key={item.id}>
                  <TableCell className="text-sm">{item.name}</TableCell>
                  <TableCell className="text-center text-[var(--color-esenziat-text-muted)]">{Number(item.current_stock || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                  <TableCell className="text-right text-[var(--color-esenziat-text-muted)]">₹{Number(item.cost_price || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                  <TableCell className="text-right font-medium">₹{(Number(item.current_stock || 0) * Number(item.cost_price || 0)).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card className="text-center">
        <p className="text-sm text-[var(--color-esenziat-text-muted)]">All figures are derived from actual persisted data and reflect gross sales, discounts, taxes and net sales separately.</p>
      </Card>
    </div>
  );
}
