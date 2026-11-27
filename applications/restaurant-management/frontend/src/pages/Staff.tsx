import { useState, useEffect } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Badge, Modal, Input, Select, Empty, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function Staff() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', role: 'cashier' });
  const [formError, setFormError] = useState<string | null>(null);

  const apiUrl = webConfig.apiUrl;

  const load = async (q = '') => {
    setLoading(true);
    try {
      const res = await fetch(`${apiUrl}/staff?search=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (res.ok) setItems(data.items || []);
      else setError('Failed to load staff.');
    } catch {
      setError('Failed to load staff.');
    }
    setLoading(false);
  };

  useEffect(() => {
    const t = setTimeout(() => load(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const createStaff = async () => {
    setFormError(null);
    try {
      const res = await fetch(`${apiUrl}/staff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          phone: form.phone || undefined,
          role: form.role,
          password: 'demo1234',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Failed to create staff.');
      setItems((prev) => [data.item, ...prev]);
      setModalOpen(false);
      setForm({ name: '', email: '', phone: '', role: 'cashier' });
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Staff</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Staff directory, roles, assignments and documents.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M12 5v14M5 12h14" /></svg>
          Add Staff
        </Button>
      </div>

      <Card className="max-w-md">
        <input
          type="search"
          placeholder="Search staff by name, email or phone..."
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
          <Empty message="No staff yet. Add staff and assign roles and branches." action={<Button onClick={() => setModalOpen(true)}>Add Staff</Button>} />
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeadCell>Name</TableHeadCell>
                <TableHeadCell>Email</TableHeadCell>
                <TableHeadCell>Phone</TableHeadCell>
                <TableHeadCell>Role</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
              </tr>
            </TableHead>
            <TableBody>
              {items.map((s) => (
                <tr key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)] text-sm">{s.email}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)] text-sm">{s.phone || '—'}</TableCell>
                  <TableCell>
                    <span className={`inline-flex items-center gap-1 text-sm ${s.role === 'cashier' ? 'text-[var(--color-essenziat-accent)]' : 'text-[var(--color-esenziat-text-muted)]'}`}>
                      <span className="h-2 w-2 rounded-full bg-current opacity-60" />
                      {s.role?.replace('_', ' ') || '—'}
                    </span>
                  </TableCell>
                  <TableCell><Badge variant={s.status === 'active' ? 'success' : 'default'}>{s.status}</Badge></TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Staff" footer={
        <>
          <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button onClick={createStaff}>Add</Button>
        </>
      }>
        <form onSubmit={(e) => { e.preventDefault(); createStaff(); }} className="space-y-4">
          <Input label="Full Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Priya Nair" required />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="priya@example.com" required />
          <Input label="Phone (optional)" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+91 98765 43210" />
          <Select label="Role" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))} options={[
            { value: 'cashier', label: 'Cashier' },
            { value: 'waiter', label: 'Waiter' },
            { value: 'chef', label: 'Chef' },
            { value: 'manager', label: 'Manager' },
          ]} />
          {formError && <p className="text-sm text-[var(--color-esenziat-error)]">{formError}</p>}
        </form>
      </Modal>
    </div>
  );
}
