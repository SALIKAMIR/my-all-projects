import { useState, useEffect } from 'react';
import { useRouter } from '../router';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Badge, Modal, Input, Select, Empty, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function Branches() {
  const { location } = useRouter();
  const search = new URLSearchParams(location.search).get('org') || '';
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', slug: '', type: 'outlet', publicOrderingEnabled: false });
  const [formError, setFormError] = useState<string | null>(null);

  const apiUrl = webConfig.apiUrl;

  useEffect(() => {
    let cancelled = false;
    const url = search ? `${apiUrl}/branches?org=${search}` : `${apiUrl}/branches`;
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setItems(data.items || []);
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load branches.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      const res = await fetch(`${apiUrl}/branches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name, slug: form.slug, type: form.type, publicOrderingEnabled: form.publicOrderingEnabled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Failed to create branch.');
      setItems((prev) => [data.item, ...prev]);
      setModalOpen(false);
      setForm({ name: '', slug: '', type: 'outlet', publicOrderingEnabled: false });
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Card><Skeleton className="h-32 w-full" /></Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Branches</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Manage outlets, cloud kitchens and delivery hubs.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M12 5v14M5 12h14" /></svg>
          New Branch
        </Button>
      </div>

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      <Card>
        {items.length === 0 ? (
          <Empty message="No branches yet. Create an outlet to start managing operations." action={<Button onClick={() => setModalOpen(true)}>New Branch</Button>} />
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeadCell>Name</TableHeadCell>
                <TableHeadCell>Type</TableHeadCell>
                <TableHeadCell>Slug</TableHeadCell>
                <TableHeadCell>Public Ordering</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
              </tr>
            </TableHead>
            <TableBody>
              {items.map((b) => (
                <tr key={b.id}>
                  <TableCell className="font-medium">{b.name}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)]">{b.type?.replace('_', ' ') || 'outlet'}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)] font-mono text-xs">{b.slug}</TableCell>
                  <TableCell>{b.settings?.public_ordering_enabled ? <Badge variant="accent">Enabled</Badge> : <Badge variant="default">Disabled</Badge>}</TableCell>
                  <TableCell><Badge variant={b.status === 'active' ? 'success' : 'default'}>{b.status}</Badge></TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Branch" footer={
        <>
          <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button onClick={handleSubmit}>Create</Button>
        </>
      }>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Branch Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Main Outlet" required />
          <Input label="Slug" value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value.replace(/[^a-z0-9-]/g, '-').toLowerCase() }))} placeholder="main-outlet" required />
          <Select label="Type" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} options={[
            { value: 'outlet', label: 'Outlet' },
            { value: 'cloud_kitchen', label: 'Cloud Kitchen' },
            { value: 'delivery_hub', label: 'Delivery Hub' },
          ]} />
          <label className="flex items-center gap-2 text-sm text-[var(--color-esenziat-text)]">
            <input type="checkbox" checked={form.publicOrderingEnabled} onChange={(e) => setForm((f) => ({ ...f, publicOrderingEnabled: e.target.checked }))} className="rounded border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)]" />
            Enable public ordering for this branch
          </label>
          {formError && <p className="text-sm text-[var(--color-esenziat-error)]">{formError}</p>}
        </form>
      </Modal>
    </div>
  );
}
