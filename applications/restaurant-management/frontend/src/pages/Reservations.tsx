import { useState, useEffect } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Badge, Modal, Input, Empty, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function Reservations() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ guest_name: '', no_of_guests: '2', reserved_at: '', duration_minutes: '60', contact_phone: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const apiUrl = webConfig.apiUrl;

  useEffect(() => {
    let cancelled = false;
    fetch(`${apiUrl}/reservations`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setItems(data.items || []);
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load reservations.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const createReservation = async () => {
    setFormError(null);
    try {
      const res = await fetch(`${apiUrl}/reservations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guest_name: form.guest_name,
          no_of_guests: parseInt(form.no_of_guests, 10) || 2,
          reserved_at: form.reserved_at,
          duration_minutes: parseInt(form.duration_minutes, 10) || 60,
          contact_phone: form.contact_phone || undefined,
          source: 'phone',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Failed to create reservation.');
      setItems((prev) => [data.item, ...prev]);
      setModalOpen(false);
      setForm({ guest_name: '', no_of_guests: '2', reserved_at: '', duration_minutes: '60', contact_phone: '' });
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  const statusBadge = (status: string) => {
    const map: Record<string, 'default' | 'accent' | 'success' | 'warn' | 'error'> = {
      pending: 'warn',
      confirmed: 'accent',
      seated: 'success',
      completed: 'success',
      no_show: 'error',
      cancelled: 'error',
    };
    return <Badge variant={map[status] || 'default'}>{status?.replace('_', ' ')}</Badge>;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Reservations</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Bookings, no-show tracking and waitlist management.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M12 5v14M5 12h14" /></svg>
          New Reservation
        </Button>
      </div>

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      <Card>
        {loading ? (
          <div className="py-8 text-center"><Skeleton className="h-4 w-32 mx-auto" /></div>
        ) : items.length === 0 ? (
          <Empty message="No reservations yet. Create reservations to manage bookings and table assignment." action={<Button onClick={() => setModalOpen(true)}>New Reservation</Button>} />
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeadCell>Guest</TableHeadCell>
                <TableHeadCell>Time</TableHeadCell>
                <TableHeadCell>Guests</TableHeadCell>
                <TableHeadCell>Duration</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell>Contact</TableHeadCell>
              </tr>
            </TableHead>
            <TableBody>
              {items.map((r) => (
                <tr key={r.id}>
                  <TableCell className="font-medium">{r.guest_name}</TableCell>
                  <TableCell className="font-mono text-sm text-[var(--color-esenziat-text-muted)]">{r.reserved_at ? new Date(r.reserved_at).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' }) : '—'}</TableCell>
                  <TableCell className="text-center">{r.no_of_guests}</TableCell>
                  <TableCell className="text-center text-[var(--color-esenziat-text-muted)]">{r.duration_minutes} min</TableCell>
                  <TableCell>{statusBadge(r.status)}</TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)] text-xs">{r.contact_phone || '—'}</TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Reservation" footer={
        <>
          <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button onClick={createReservation}>Create</Button>
        </>
      }>
        <form onSubmit={(e) => { e.preventDefault(); createReservation(); }} className="space-y-4">
          <Input label="Guest Name" value={form.guest_name} onChange={(e) => setForm((f) => ({ ...f, guest_name: e.target.value }))} placeholder="Rajesh Kumar" required />
          <div className="grid grid-cols-2 gap-4">
            <Input label="No. of Guests" type="number" min="1" value={form.no_of_guests} onChange={(e) => setForm((f) => ({ ...f, no_of_guests: e.target.value }))} required />
            <Input label="Duration (min)" type="number" min="15" value={form.duration_minutes} onChange={(e) => setForm((f) => ({ ...f, duration_minutes: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input label="Date & Time" type="datetime-local" value={form.reserved_at} onChange={(e) => setForm((f) => ({ ...f, reserved_at: e.target.value }))} required />
            <Input label="Phone (optional)" value={form.contact_phone} onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))} placeholder="+91 98765 43210" />
          </div>
          {formError && <p className="text-sm text-[var(--color-esenziat-error)]">{formError}</p>}
        </form>
      </Modal>
    </div>
  );
}
