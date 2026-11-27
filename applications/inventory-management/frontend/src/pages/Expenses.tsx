import { useState, type FormEvent } from 'react';
import { Plus, Trash2, Receipt, Search, Filter } from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { money, monthLabel } from '../lib/format';
import { Badge, Empty, ErrorNote, Modal, Panel, SkeletonRows, Stat } from '../components/ui';
import { useToast } from '../components/Toast';
import type { Expense } from '../types';

const CATEGORIES = [
  'Rent & Lease',
  'Utilities & Electricity',
  'Staff Salaries & Wages',
  'Logistics & Courier',
  'Packaging & Supplies',
  'Marketing & Ads',
  'Store Maintenance',
  'Software & IT',
  'Taxes & Licences',
  'Miscellaneous',
];

export default function Expenses() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [openModal, setOpenModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [formCategory, setFormCategory] = useState(CATEGORIES[0]);
  const [formTitle, setFormTitle] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formMethod, setFormMethod] = useState('bank');
  const [formRef, setFormRef] = useState('');
  const [formDesc, setFormDesc] = useState('');

  const { data, loading, error, reload } = useApi(() => api.expenses({ q, category }), [q, category]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formAmount || Number(formAmount) <= 0) {
      toast.push('Please enter title and positive amount', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.createExpense({
        category: formCategory,
        title: formTitle.trim(),
        amount: Number(formAmount),
        expense_date: formDate,
        payment_method: formMethod,
        reference: formRef.trim(),
        description: formDesc.trim(),
      });
      toast.push('Expense recorded successfully', 'success');
      setOpenModal(false);
      setFormTitle('');
      setFormAmount('');
      setFormRef('');
      setFormDesc('');
      reload();
    } catch (err: any) {
      toast.push(err.message || 'Failed to save expense', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this expense entry?')) return;
    try {
      await api.deleteExpense(id);
      toast.push('Expense removed', 'info');
      reload();
    } catch (err: any) {
      toast.push(err.message || 'Failed to remove', 'error');
    }
  };

  return (
    <div className="page">
      <div className="hero">
        <div className="between" style={{ alignItems: 'flex-start', gap: 20 }}>
          <div>
            <h2>Operating Expenses & Overhead Ledger</h2>
            <p>
              Track non-inventory business operational costs, store utilities, logistics, and staff payroll to derive true net profit.
            </p>
          </div>
          <button className="btn btn-rose" onClick={() => setOpenModal(true)}>
            <Plus size={16} /> Record Expense
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <Stat
          label="Total All-Time Expenses"
          value={money(data?.summary.total_expenses || 0)}
          sub={`${data?.summary.total_count || 0} recorded vouchers`}
          tone="rose"
        />
        <Stat
          label="This Month Overheads"
          value={money(data?.summary.this_month || 0)}
          sub="Current operating cycle"
          tone="amber"
        />
        <Stat
          label="Expense Categories"
          value={CATEGORIES.length}
          sub="Pre-configured tax classes"
          tone="cyan"
        />
      </div>

      <Panel
        title="Expense Register"
        actions={
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ position: 'relative', width: 220 }}>
              <input
                className="input"
                style={{ paddingLeft: 30 }}
                placeholder="Search expense, ref..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <Search size={14} style={{ position: 'absolute', left: 10, top: 12, opacity: 0.5 }} />
            </div>
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        }
      >
        {loading && !data ? (
          <SkeletonRows rows={5} />
        ) : error ? (
          <ErrorNote message={error} onRetry={reload} />
        ) : !data?.items.length ? (
          <Empty title="No expense entries found" sub="Record your operational costs to accurately report business net profit." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Title / Purpose</th>
                  <th>Category</th>
                  <th>Payment Method</th>
                  <th>Reference</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <b style={{ fontFamily: 'var(--font-mono)' }}>{item.expense_date}</b>
                    </td>
                    <td>
                      <div>
                        <b>{item.title}</b>
                        {item.description && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.description}</div>}
                      </div>
                    </td>
                    <td>
                      <Badge tone="cyan">{item.category}</Badge>
                    </td>
                    <td style={{ textTransform: 'uppercase', fontSize: 12 }}>{item.payment_method}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{item.reference || '—'}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--rose)' }}>{money(item.amount)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="icon-btn" onClick={() => handleDelete(item.id)} title="Delete voucher">
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Modal open={openModal} title="Record Operating Expense" onClose={() => setOpenModal(false)}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label className="label">Expense Category *</label>
            <select className="input" value={formCategory} onChange={(e) => setFormCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Title / Payee *</label>
            <input
              className="input"
              required
              placeholder="e.g. November Store Electricity, Commercial Rent"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label className="label">Amount (₹) *</label>
              <input
                type="number"
                step="0.01"
                required
                className="input"
                placeholder="0.00"
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Expense Date *</label>
              <input
                type="date"
                required
                className="input"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label className="label">Payment Method</label>
              <select className="input" value={formMethod} onChange={(e) => setFormMethod(e.target.value)}>
                <option value="bank">Bank Transfer / NEFT</option>
                <option value="upi">UPI / QR</option>
                <option value="cash">Cash Register</option>
                <option value="card">Corporate Card</option>
              </select>
            </div>
            <div>
              <label className="label">Reference / Bill No</label>
              <input
                className="input"
                placeholder="e.g. UTR-982183 / INV-049"
                value={formRef}
                onChange={(e) => setFormRef(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="label">Description / Notes</label>
            <textarea
              className="input"
              rows={2}
              placeholder="Additional audit details or invoice notes"
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setOpenModal(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-rose" disabled={saving}>
              {saving ? 'Saving...' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
