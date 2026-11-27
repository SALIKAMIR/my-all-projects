import { useState, useEffect } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Badge, Modal, Input, Empty, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function Customers() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const apiUrl = webConfig.apiUrl;

  const load = async (q = '') => {
    setLoading(true);
    try {
      const res = await fetch(`${apiUrl}/customers?search=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (res.ok) setItems(data.items || []);
      else setError('Failed to load customers.');
    } catch {
      setError('Failed to load customers.');
    }
    setLoading(false);
  };

  useEffect(() => {
    const t = setTimeout(() => load(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const createCustomer = async () => {
    setFormError(null);
    try {
      const res = await fetch(`${apiUrl}/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name, email: form.email || undefined, phone: form.phone || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Failed to create customer.');
      setItems((prev) => [data.item, ...prev]);
      setModalOpen(false);
      setForm({ name: '', email: '', phone: '' });
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  const statusBadge = (status: string) => {
    if (status === 'active') return <Badge variant="success">Active</Badge>;
    if (status === 'inactive') return <Badge variant="default">Inactive</Badge>;
    return <Badge variant="default">{status}</Badge>;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Customers</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Customer profiles, order history, preferences and feedback.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M12 5v14M5 12h14" /></svg>
          New Customer
        </Button>
      </div>

      <Card className="max-w-md">
        <input
          type="search"
          placeholder="Search customers by name, email or phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-md border border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)] px-3 py-2 text-sm text-[var(--color-esenziat-text)] placeholder:text-[var(--color-esenziat-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-essenziat-accent)]"
        />
      </Card>

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      <Card>
        {loading ? (
          <div className="py-8 text-center"><Skeleton className="h-4 w-32 mx-auto" /></div>
        ) : items.length === 0 ? (
          <Empty message="No customers yet. Add customers to track orders, preferences and loyalty." action={<Button onClick={() => setModalOpen(true)}>New Customer</Button>} />
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeadCell>Name</TableHeadCell>
                <TableHeadCell>Contact</TableHeadCell>
                <TableHeadCell>Tags</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
              </tr>
            </TableHead>
            <TableBody>
              {items.map((c) => (
                <tr key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)] text-sm">
                    {c.email || c.phone ? (
                      <div className="flex gap-3 text-xs">
                        {c.email && <span>{c.email}</span>}
                        {c.phone && <span>{c.phone}</span>}
                      </div>
                    ) : <span className="text-[var(--color-esenziat-text-muted)]">No contact</span>}
                  </TableCell>
                  <TableCell>
                    {c.tags && c.tags.length ? (
                      <div className="flex flex-wrap gap-1">
                        {c.tags.map((t: string) => (
                          <Badge key={t} variant="default" className="text-[10px]">{t}</Badge>
                        ))}
                      </div>
                    ) : <span className="text-[var(--color-esenziat-text-muted)] text-xs">—</span>}
                  </TableCell>
                  <TableCell>{statusBadge(c.status)}</TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Customer" footer={
        <>
          <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button onClick={createCustomer}>Create</Button>
        </>
      }>
        <form onSubmit={(e) => { e.preventDefault(); createCustomer(); }} className="space-y-4">
          <Input label="Full Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Amit Sharma" required />
          <Input label="Email (optional)" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="amit@example.com" />
          <Input label="Phone (optional)" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+91 98765 43210" />
          {formError && <p className="text-sm text-[var(--color-esenziat-error)]">{formError}</p>}
        </form>
      </Modal>
    </div>
  );
}
