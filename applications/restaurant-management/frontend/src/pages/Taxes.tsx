import React, { useState, useEffect } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Input, Badge, Toast, Modal } from '../components/ui';
import { webConfig } from '../env';

interface TaxRate {
  id: string;
  name: string;
  code?: string;
  rate_percent: number | string;
  is_inclusive: boolean;
  is_active: boolean;
  components?: { CGST?: number; SGST?: number; IGST?: number };
}

export function Taxes() {
  const [taxes, setTaxes] = useState<TaxRate[]>([]);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // New tax rate modal
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [ratePercent, setRatePercent] = useState('5.0');
  const [isInclusive, setIsInclusive] = useState(false);
  const [cgst, setCgst] = useState('2.5');
  const [sgst, setSgst] = useState('2.5');

  const apiUrl = webConfig.apiUrl;

  const loadTaxes = async () => {
    try {
      const res = await fetch(`${apiUrl}/taxes`);
      const data = res.ok ? await res.json() : { data: [] };
      setTaxes(data.data || []);
    } catch {
      setToast({ message: 'Failed to load tax configuration', type: 'error' });
    }
  };

  useEffect(() => {
    loadTaxes();
  }, [apiUrl]);

  const handleCreateTax = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name,
        code: code || undefined,
        rate_percent: parseFloat(ratePercent) || 0,
        is_inclusive: isInclusive,
        is_active: true,
        components: {
          CGST: parseFloat(cgst) || 0,
          SGST: parseFloat(sgst) || 0,
        },
      };

      const res = await fetch(`${apiUrl}/taxes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to create tax rate');

      setToast({ message: 'Tax rate configured successfully', type: 'success' });
      setModalOpen(false);
      setName('');
      setCode('');
      loadTaxes();
    } catch (err: any) {
      setToast({ message: err.message, type: 'error' });
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-esenziat-text)]">
            Tax Management & GST
          </h1>
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">
            Configurable tax rates, CGST/SGST splits, inclusive/exclusive pricing rules.
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setModalOpen(true)}>+ Add Tax Rate</Button>
        </div>
      </div>

      <Card>
        {taxes.length === 0 ? (
          <div className="py-12 text-center text-sm text-[var(--color-esenziat-text-muted)]">
            No tax rates configured yet.
          </div>
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeadCell>Tax Name</TableHeadCell>
                <TableHeadCell>Code</TableHeadCell>
                <TableHeadCell>Rate (%)</TableHeadCell>
                <TableHeadCell>Pricing Mode</TableHeadCell>
                <TableHeadCell>Components</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
              </tr>
            </TableHead>
            <TableBody>
              {taxes.map((t) => (
                <tr key={t.id}>
                  <TableCell className="font-medium text-[var(--color-esenziat-text)]">
                    {t.name}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-[var(--color-esenziat-text-muted)]">
                    {t.code || '—'}
                  </TableCell>
                  <TableCell className="font-mono font-bold text-[var(--color-essenziat-accent)]">
                    {Number(t.rate_percent).toFixed(1)}%
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.is_inclusive ? 'default' : 'accent'}>
                      {t.is_inclusive ? 'Inclusive' : 'Exclusive (Added to Bill)'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs font-mono">
                    {t.components ? (
                      <span>
                        CGST: {t.components.CGST ?? 0}% | SGST: {t.components.SGST ?? 0}%
                      </span>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.is_active ? 'success' : 'warn'}>
                      {t.is_active ? 'Active' : 'Disabled'}
                    </Badge>
                  </TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Add Tax Modal */}
      {modalOpen && (
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Configure New Tax Rate"
        >
          <form onSubmit={handleCreateTax} className="space-y-3">
            <Input
              label="Tax Name"
              placeholder="e.g. Restaurant GST 5%"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Code"
                placeholder="GST5"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <Input
                label="Total Rate (%)"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={ratePercent}
                onChange={(e) => setRatePercent(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="CGST Component (%)"
                type="number"
                min="0"
                max="50"
                step="0.01"
                value={cgst}
                onChange={(e) => setCgst(e.target.value)}
              />
              <Input
                label="SGST Component (%)"
                type="number"
                min="0"
                max="50"
                step="0.01"
                value={sgst}
                onChange={(e) => setSgst(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="inclusive"
                checked={isInclusive}
                onChange={(e) => setIsInclusive(e.target.checked)}
                className="rounded border-[var(--color-esenziat-border)]"
              />
              <label htmlFor="inclusive" className="text-xs text-[var(--color-esenziat-text)]">
                Tax-Inclusive Pricing (Menu prices already include this tax)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <Button variant="ghost" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Tax Rate</Button>
            </div>
          </form>
        </Modal>
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-50">
          <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}
