import { useState, useEffect } from 'react';
import { Link } from '../router';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Badge, Modal, Input, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function Organizations() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', slug: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const apiUrl = webConfig.apiUrl;

  useEffect(() => {
    let cancelled = false;
    fetch(`${apiUrl}/organizations`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setItems(data.items || []);
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load organizations.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      const res = await fetch(`${apiUrl}/organizations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name, slug: form.slug }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Failed to create organization.');
      setItems((prev) => [data.item, ...prev]);
      setModalOpen(false);
      setForm({ name: '', slug: '' });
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
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Organizations</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Manage restaurant organizations and business profiles.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M12 5v14M5 12h14" /></svg>
          New Organization
        </Button>
      </div>

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      <Card>
        {items.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-[var(--color-esenziat-text-muted)]">No organizations yet. Create one to get started.</p>
            <Button className="mt-3" onClick={() => setModalOpen(true)}>New Organization</Button>
          </div>
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeadCell>Name</TableHeadCell>
                <TableHeadCell>Slug</TableHeadCell>
                <TableHeadCell>Public Ordering</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell>Branches</TableHeadCell>
              </tr>
            </TableHead>
            <TableBody>
              {items.map((org) => (
                <tr key={org.id}>
                  <TableCell className="font-medium">{org.name}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)] font-mono text-xs">{org.slug}</TableCell>
                  <TableCell>{org.public_ordering_enabled ? <Badge variant="accent">Enabled</Badge> : <Badge variant="default">Disabled</Badge>}</TableCell>
                  <TableCell><Badge variant={org.status === 'active' ? 'success' : 'default'}>{org.status}</Badge></TableCell>
                  <TableCell>
                    <Link to={`/branches?org=${org.id}`} className="text-sm text-[var(--color-essenziat-accent)] hover:underline">Manage</Link>
                  </TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Organization" footer={
        <>
          <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button onClick={handleSubmit}>Create</Button>
        </>
      }>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Organization Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Essenziat Table" required />
          <Input label="Slug" value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value.replace(/[^a-z0-9-]/g, '-').toLowerCase() }))} placeholder="essenziat-table" required />
          {formError && <p className="text-sm text-[var(--color-esenziat-error)]">{formError}</p>}
        </form>
      </Modal>
    </div>
  );
}
