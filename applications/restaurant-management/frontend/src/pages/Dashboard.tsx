import { useState, useEffect } from 'react';
import { Link } from '../router';
import { Card, Badge, Skeleton, Button } from '../components/ui';
import { webConfig } from '../env';

interface DashStats {
  gross_sales: number;
  net_sales: number;
  orders: number;
  aov: number;
  top_item: { name: string; quantity: number } | null;
  recent_orders: { id: string; type: string; total: number; status: string }[];
  inventory_alerts: { name: string; available: number; min: number }[];
  low_stock_count: number;
}

export function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const apiUrl = webConfig.apiUrl;
    Promise.all([
      fetch(`${apiUrl}/orders?status=completed&pageSize=10`),
      fetch(`${apiUrl}/reports/sales/summary?from=2026-01-01`),
      fetch(`${apiUrl}/inventory/alerts/low-stock`),
    ])
      .then(async ([ordersRes, salesRes, lowStockRes]) => {
        const orders = ordersRes.ok ? await ordersRes.json() : null;
        const sales = salesRes.ok ? await salesRes.json() : null;
        const lowStock = lowStockRes.ok ? await lowStockRes.json() : null;
        if (cancelled) return;
        if (!ordersRes.ok || !salesRes.ok) {
          setError('Could not load dashboard data.');
          return;
        }
        const recent = (orders.items || []).slice(0, 5).map((o: any) => ({
          id: o.id,
          type: o.type,
          total: Number(o.total_amount || 0),
          status: o.status,
        }));
        const topItem: DashStats['top_item'] = null;
        setStats({
          gross_sales: Number(sales.gross_sales || 0),
          net_sales: Number(sales.net_sales || 0),
          orders: Number(orders.totalCount || 0),
          aov: Number(sales.gross_sales || 0) / Math.max(1, Number(orders.totalCount || 0)),
          top_item: topItem,
          recent_orders: recent,
          inventory_alerts: (lowStock.items || []).slice(0, 4).map((i: any) => ({
            name: i.name || 'Item',
            available: Number(i.available_stock || 0),
            min: Number(i.min_stock_level || 0),
          })),
          low_stock_count: (lowStock.items || []).length,
        });
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load dashboard.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Dashboard</h1>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Card key={i} className="p-4"><Skeleton className="h-4 w-20 mb-2" /><Skeleton className="h-8 w-24" /></Card>)}
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Dashboard</h1>
        <Card className="p-6 text-center">
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">{error || 'No data yet.'}</p>
          <Button className="mt-4">Refresh</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Dashboard</h1>
        <div className="flex gap-2">
          <Badge variant="accent">{webConfig.brandCompany}</Badge>
          <Badge variant="default">Demo Mode</Badge>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-sm text-[var(--color-esenziat-text-muted)]">Gross Sales</div>
          <div className="mt-1 text-2xl font-semibold text-[var(--color-essenziat-accent)]">₹{stats.gross_sales.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
        </Card>
        <Card>
          <div className="text-sm text-[var(--color-esenziat-text-muted)]">Net Sales</div>
          <div className="mt-1 text-2xl font-semibold text-[var(--color-esenziat-text)]">₹{stats.net_sales.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
        </Card>
        <Card>
          <div className="text-sm text-[var(--color-esenziat-text-muted)]">Orders</div>
          <div className="mt-1 text-2xl font-semibold text-[var(--color-esenziat-text)]">{stats.orders}</div>
        </Card>
        <Card>
          <div className="text-sm text-[var(--color-esenziat-text-muted)]">Avg Order Value</div>
          <div className="mt-1 text-2xl font-semibold text-[var(--color-esenziat-text)]">₹{stats.aov.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--color-esenziat-text)]">Recent Orders</h2>
            <Link to="/orders" className="text-sm text-[var(--color-essenziat-accent)] hover:underline">View all</Link>
          </div>
          {stats.recent_orders.length === 0 ? (
            <div className="text-sm text-[var(--color-esenziat-text-muted)] py-4 text-center">No completed orders yet.</div>
          ) : (
            <div className="space-y-2">
              {stats.recent_orders.map((o) => (
                <div key={o.id} className="flex items-center justify-between rounded-lg bg-[var(--color-esenziat-surface-2)] px-3 py-2 text-sm">
                  <div>
                    <div className="text-[var(--color-esenziat-text)]">#{o.id.slice(-6)}</div>
                    <div className="text-xs text-[var(--color-esenziat-text-muted)]">{o.type?.replace('_', ' ')}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[var(--color-esenziat-text)]">₹{o.total.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                    <Badge variant={o.status === 'completed' ? 'success' : 'default'}>{o.status?.replace('_', ' ')}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--color-esenziat-text)]">Inventory Alerts</h2>
            <Link to="/inventory" className="text-sm text-[var(--color-essenziat-accent)] hover:underline">View all</Link>
          </div>
          {stats.low_stock_count === 0 ? (
            <div className="text-sm text-[var(--color-esenziat-text-muted)] py-4 text-center">No low-stock alerts.</div>
          ) : (
            <div className="space-y-2">
              {stats.inventory_alerts.map((a) => (
                <div key={a.name} className="flex items-center justify-between rounded-lg bg-[var(--color-esenziat-surface-2)] px-3 py-2 text-sm">
                  <div>
                    <div className="text-[var(--color-esenziat-text)]">{a.name}</div>
                    <div className="text-xs text-[var(--color-esenziat-text-muted)]">Available {a.available} • Min {a.min}</div>
                  </div>
                  <Badge variant="warn">Low</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--color-esenziat-text)]">Top Selling Items</h2>
          <Link to="/reports" className="text-sm text-[var(--color-essenziat-accent)] hover:underline">Reports</Link>
        </div>
        {stats.top_item ? (
          <div className="flex items-center justify-between rounded-lg bg-[var(--color-esenziat-surface-2)] px-3 py-2 text-sm">
            <span className="text-[var(--color-esenziat-text)]">{stats.top_item.name}</span>
            <span className="text-[var(--color-esenziat-text-muted)]">{stats.top_item.quantity} sold</span>
          </div>
        ) : (
          <div className="text-sm text-[var(--color-esenziat-text-muted)] py-4 text-center">No sales data yet.</div>
        )}
      </Card>
    </div>
  );
}
