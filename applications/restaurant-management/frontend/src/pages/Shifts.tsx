import { useState, useEffect } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Badge, Modal, Input, Empty, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function Shifts() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ start_time: '', end_time: '', notes: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const apiUrl = webConfig.apiUrl;

  useEffect(() => {
    let cancelled = false;
    fetch(`${apiUrl}/shifts`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setItems(data.items || []);
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load shifts.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const createShift = async () => {
    setFormError(null);
    try {
      const res = await fetch(`${apiUrl}/shifts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          start_time: form.start_time,
          end_time: form.end_time,
          notes: form.notes || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Failed to create shift.');
      setItems((prev) => [data.item, ...prev]);
      setModalOpen(false);
      setForm({ start_time: '', end_time: '', notes: '' });
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  const statusBadge = (status: string) => {
    const map: Record<string, 'default' | 'accent' | 'success' | 'warn' | 'error'> = {
      scheduled: 'accent',
      open: 'success',
      closed: 'success',
      cancelled: 'error',
    };
    return <Badge variant={map[status] || 'default'}>{status}</Badge>;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Shifts</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Shift scheduling, attendance and handover.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M12 5v14M5 12h14" /></svg>
          New Shift
        </Button>
      </div>

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      <Card>
        {loading ? (
          <div className="py-8 text-center"><Skeleton className="h-4 w-32 mx-auto" /></div>
        ) : items.length === 0 ? (
          <Empty message="No shifts scheduled yet. Create shifts to manage staff scheduling and attendance." action={<Button onClick={() => setModalOpen(true)}>New Shift</Button>} />
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeadCell>Shift</TableHeadCell>
                <TableHeadCell>Start</TableHeadCell>
                <TableHeadCell>End</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell>Notes</TableHeadCell>
              </tr>
            </TableHead>
            <TableBody>
              {items.map((s) => (
                <tr key={s.id}>
                  <TableCell className="font-medium font-mono text-xs">#{s.id.slice(-6).toUpperCase()}</TableCell>
                  <TableCell className="text-sm">{s.start_time ? new Date(s.start_time).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' }) : '—'}</TableCell>
                  <TableCell className="text-sm">{s.end_time ? new Date(s.end_time).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' }) : '—'}</TableCell>
                  <TableCell>{statusBadge(s.status)}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)] text-xs max-w-[200px] truncate">{s.notes || '—'}</TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Shift" footer={
        <>
          <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button onClick={createShift}>Create</Button>
        </>
      }>
        <form onSubmit={(e) => { e.preventDefault(); createShift(); }} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="Start Time" type="datetime-local" value={form.start_time} onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))} required />
            <Input label="End Time" type="datetime-local" value={form.end_time} onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))} required />
          </div>
          <Input label="Notes (optional)" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Morning prep shift" />
          {formError && <p className="text-sm text-[var(--color-esenziat-error)]">{formError}</p>}
        </form>
      </Modal>
    </div>
  );
}
