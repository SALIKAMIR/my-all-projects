import { useState, useEffect } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Badge, Modal, Input, Select, Empty, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function Expenses() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ category: 'other', type: 'other', amount: '', date: '', description: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const apiUrl = webConfig.apiUrl;

  useEffect(() => {
    let cancelled = false;
    fetch(`${apiUrl}/expenses`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setItems(data.items || []);
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load expenses.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const createExpense = async () => {
    setFormError(null);
    try {
      const res = await fetch(`${apiUrl}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: form.category,
          type: form.type,
          amount: parseFloat(form.amount) || 0,
          date: form.date,
          description: form.description || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Failed to create expense.');
      setItems((prev) => [data.item, ...prev]);
      setModalOpen(false);
      setForm({ category: 'other', type: 'other', amount: '', date: '', description: '' });
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  const grandTotal = items.reduce((acc, e) => acc + Number(e.amount || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Expenses</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Expense tracking, approvals and financial reporting.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M12 5v14M5 12h14" /></svg>
          Add Expense
        </Button>
      </div>

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      <div className="flex items-center justify-between">
        <div className="text-sm text-[var(--color-esenziat-text-muted)]">
          {items.length} expense{items.length !== 1 ? 's' : ''}
        </div>
        <div className="text-sm font-semibold text-[var(--color-esenziat-text)]">
          Total: <span className="text-[var(--color-essenziat-accent)]">₹{grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
        </div>
      </div>

      <Card>
        {loading ? (
          <div className="py-8 text-center"><Skeleton className="h-4 w-32 mx-auto" /></div>
        ) : items.length === 0 ? (
          <Empty message="No expenses recorded yet. Add expenses to track costs." action={<Button onClick={() => setModalOpen(true)}>Add Expense</Button>} />
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeadCell>Date</TableHeadCell>
                <TableHeadCell>Category</TableHeadCell>
                <TableHeadCell>Type</TableHeadCell>
                <TableHeadCell>Amount</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell>Description</TableHeadCell>
              </tr>
            </TableHead>
            <TableBody>
              {items.map((e) => (
                <tr key={e.id}>
                  <TableCell className="font-mono text-xs text-[var(--color-esenziat-text-muted)]">{e.date ? new Date(e.date).toLocaleDateString('en-IN') : '—'}</TableCell>
                  <TableCell className="text-sm">{e.category?.replace('_', ' ') || '—'}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)] text-sm">{e.type?.replace('_', ' ') || '—'}</TableCell>
                  <TableCell className="font-mono text-sm font-medium">₹{Number(e.amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                  <TableCell><Badge variant={e.status === 'approved' ? 'success' : e.status === 'rejected' ? 'error' : 'default'}>{e.status || 'pending'}</Badge></TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)] text-xs max-w-[160px] truncate">{e.description || '—'}</TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Expense" footer={
        <>
          <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button onClick={createExpense}>Add</Button>
        </>
      }>
        <form onSubmit={(e) => { e.preventDefault(); createExpense(); }} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="Date" type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} required />
            <Input label="Amount (₹)" type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} required />
          </div>
          <Select label="Category" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} options={[
            { value: 'vendor', label: 'Vendor' },
            { value: 'utility', label: 'Utility' },
            { value: 'rent', label: 'Rent' },
            { value: 'staff', label: 'Staff' },
            { value: 'maintenance', label: 'Maintenance' },
            { value: 'marketing', label: 'Marketing' },
            { value: 'other', label: 'Other' },
          ]} />
          <Select label="Type" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} options={[
            { value: 'vendor', label: 'Vendor' },
            { value: 'utility', label: 'Utility' },
            { value: 'rent', label: 'Rent' },
            { value: 'staff', label: 'Staff' },
            { value: 'maintenance', label: 'Maintenance' },
            { value: 'marketing', label: 'Marketing' },
            { value: 'administrative', label: 'Administrative' },
            { value: 'other', label: 'Other' },
          ]} />
          <Input label="Description (optional)" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Monthly electricity bill" />
          {formError && <p className="text-sm text-[var(--color-esenziat-error)]">{formError}</p>}
        </form>
      </Modal>
    </div>
  );
}
