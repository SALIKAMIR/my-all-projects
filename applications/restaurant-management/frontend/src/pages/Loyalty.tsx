import { useState, useEffect } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Badge, Modal, Input, Empty, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function Loyalty() {
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ customer_id: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const apiUrl = webConfig.apiUrl;

  useEffect(() => {
    let cancelled = false;
    fetch(`${apiUrl}/loyalty-accounts`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setAccounts(data.items || []);
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load loyalty data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const createAccount = async () => {
    setFormError(null);
    try {
      const res = await fetch(`${apiUrl}/loyalty-accounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer_id: form.customer_id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Failed to create loyalty account.');
      setAccounts((prev) => [data.item, ...prev]);
      setModalOpen(false);
      setForm({ customer_id: '' });
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  const tierColor: Record<string, string> = {
    bronze: 'text-amber-600',
    silver: 'text-gray-300',
    gold: 'text-yellow-400',
    platinum: 'text-cyan-300',
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Loyalty</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Points, tiers, rewards and membership management.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M12 5v14M5 12h14" /></svg>
          New Loyalty Account
        </Button>
      </div>

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      <Card>
        {loading ? (
          <div className="py-8 text-center"><Skeleton className="h-4 w-32 mx-auto" /></div>
        ) : accounts.length === 0 ? (
          <Empty message="No loyalty accounts yet. Create accounts to start rewarding repeat customers." action={<Button onClick={() => setModalOpen(true)}>New Account</Button>} />
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeadCell>Customer</TableHeadCell>
                <TableHeadCell>Tier</TableHeadCell>
                <TableHeadCell>Points</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell>Joined</TableHeadCell>
              </tr>
            </TableHead>
            <TableBody>
              {accounts.map((a) => (
                <tr key={a.id}>
                  <TableCell className="font-medium text-sm">{a.customer_id ? `#${a.customer_id.slice(-6).toUpperCase()}` : '—'}</TableCell>
                  <TableCell>
                    <span className={`inline-flex items-center gap-1 text-sm ${tierColor[a.tier] || 'text-[var(--color-esenziat-text-muted)]'}`}>
                      <span className="h-2 w-2 rounded-full bg-current opacity-60" />
                      {a.tier?.charAt(0).toUpperCase() + a.tier?.slice(1) || 'Bronze'}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-sm">{Number(a.points_balance || 0).toLocaleString()} pts</TableCell>
                  <TableCell><Badge variant={a.status === 'active' ? 'success' : 'default'}>{a.status}</Badge></TableCell>
                  <TableCell className="text-[var(--color-esenziat-text-muted)] text-xs">{a.join_date ? new Date(a.join_date).toLocaleDateString('en-IN') : '—'}</TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Loyalty Account" footer={
        <>
          <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button onClick={createAccount}>Create</Button>
        </>
      }>
        <form onSubmit={(e) => { e.preventDefault(); createAccount(); }} className="space-y-4">
          <Input label="Customer ID" value={form.customer_id} onChange={(e) => setForm((f) => ({ ...f, customer_id: e.target.value }))} placeholder="Customer UUID" required />
          {formError && <p className="text-sm text-[var(--color-esenziat-error)]">{formError}</p>}
        </form>
      </Modal>
    </div>
  );
}
