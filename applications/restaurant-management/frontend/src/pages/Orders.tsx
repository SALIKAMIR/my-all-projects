import { useState, useEffect } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Badge, Empty, Tabs, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function Orders() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('all');

  const apiUrl = webConfig.apiUrl;

  useEffect(() => {
    let cancelled = false;
    fetch(`${apiUrl}/orders?pageSize=50`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setItems(data.items || []);
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load orders.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const statusCounts = {
    all: items.length,
    pending: items.filter((o) => o.status === 'pending').length,
    confirmed: items.filter((o) => o.status === 'confirmed').length,
    preparing: items.filter((o) => o.status === 'preparing').length,
    ready: items.filter((o) => o.status === 'ready').length,
    completed: items.filter((o) => o.status === 'completed').length,
    cancelled: items.filter((o) => o.status === 'cancelled' || o.status === 'voided').length,
  };

  const statusBadges: Record<string, 'default' | 'accent' | 'warn' | 'success' | 'error'> = {
    pending: 'warn',
    confirmed: 'accent',
    preparing: 'accent',
    ready: 'success',
    completed: 'success',
    cancelled: 'error',
    voided: 'error',
    refunded: 'warn',
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Tabs tabs={[{ value: 'all', label: 'All' }, { value: 'pending', label: 'Pending' }]} value="all" onChange={() => {}} />
        <Card><Skeleton className="h-48 w-full" /></Card>
      </div>
    );
  }

  const filtered = (activeTab === 'all' ? items : items.filter((o) => o.status === activeTab)).slice(0, 100);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Orders</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Manage dine-in, takeaway, delivery and online orders.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M12 5v14M5 12h14" /></svg>
            New Order
          </Button>
        </div>
      </div>

      <Tabs
        tabs={[
          { value: 'all', label: 'All', count: statusCounts.all },
          { value: 'pending', label: 'Pending', count: statusCounts.pending },
          { value: 'confirmed', label: 'Confirmed', count: statusCounts.confirmed },
          { value: 'preparing', label: 'Preparing', count: statusCounts.preparing },
          { value: 'ready', label: 'Ready', count: statusCounts.ready },
          { value: 'completed', label: 'Completed', count: statusCounts.completed },
          { value: 'cancelled', label: 'Cancelled', count: statusCounts.cancelled },
        ]}
        value={activeTab}
        onChange={(v) => setActiveTab(v)}
      />

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      <Card>
        {filtered.length === 0 ? (
          <Empty message="No orders match the current filter." />
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeadCell>Order</TableHeadCell>
                <TableHeadCell>Type</TableHeadCell>
                <TableHeadCell>Source</TableHeadCell>
                <TableHeadCell>Items</TableHeadCell>
                <TableHeadCell>Total</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
              </tr>
            </TableHead>
            <TableBody>
              {filtered.map((o) => (
                <tr key={o.id}>
                  <TableCell className="font-medium font-mono text-xs">#{o.id.slice(-8).toUpperCase()}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)]">{o.type?.replace('_', ' ') || '—'}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)]">{o.source?.replace('_', ' ') || '—'}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)]">{o.subtotal != null ? `₹${Number(o.subtotal).toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—'}</TableCell>
                  <TableCell className="font-medium">₹{Number(o.total_amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</TableCell>
                  <TableCell><Badge variant={statusBadges[o.status] || 'default'}>{o.status?.replace('_', ' ')}</Badge></TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
