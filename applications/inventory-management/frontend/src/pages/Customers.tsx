import { useState } from 'react';
import {
  CreditCard,
  Download,
  FileText,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { useToast } from '../components/Toast';
import { money, int, dateTime, downloadCsv } from '../lib/format';
import { Panel, Modal, Stat, EmptyState } from '../components/ui';
import type { Customer, CustomerStatementResponse } from '../types';

export default function Customers() {
  const toast = useToast();
  const [query, setQuery] = useState({ q: '', type: '', page: 1, limit: 20 });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    gstin: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    customer_type: 'individual',
    credit_limit: '0',
    notes: '',
  });

  const [statementData, setStatementData] = useState<CustomerStatementResponse | null>(null);
  const [paymentModal, setPaymentModal] = useState<Customer | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('bank');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data, loading, refresh } = useApi(() => api.customers(query), [query.q, query.type, query.page]);
  const customers = data?.items || [];
  const total = data?.total || 0;

  const handleOpenAdd = () => {
    setEditingCustomer(null);
    setForm({
      name: '',
      email: '',
      phone: '',
      gstin: '',
      address: '',
      city: '',
      state: '',
      pincode: '',
      customer_type: 'individual',
      credit_limit: '0',
      notes: '',
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (c: Customer) => {
    setEditingCustomer(c);
    setForm({
      name: c.name,
      email: c.email || '',
      phone: c.phone || '',
      gstin: c.gstin || '',
      address: c.address || '',
      city: c.city || '',
      state: c.state || '',
      pincode: c.pincode || '',
      customer_type: c.customer_type || 'individual',
      credit_limit: String(c.credit_limit || 0),
      notes: c.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.show('Customer name is required.', 'warning');
      return;
    }
    setIsSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
        customer_type: form.customer_type,
        credit_limit: Number(form.credit_limit) || 0,
        notes: form.notes.trim(),
      };

      if (editingCustomer) {
        await api.updateCustomer(editingCustomer.id, payload);
        toast.show('Customer record updated.', 'emerald');
      } else {
        await api.createCustomer(payload);
        toast.show('Customer added to master directory.', 'emerald');
      }

      setModalOpen(false);
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Operation failed', 'rose');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewStatement = async (customerId: number) => {
    try {
      const res = await api.customerStatement(customerId);
      setStatementData(res);
    } catch (err: any) {
      toast.show('Failed to generate customer statement', 'rose');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModal || !paymentAmount) return;
    setIsSubmitting(true);
    try {
      await api.createCustomerPayment(paymentModal.id, {
        amount: Number(paymentAmount),
        payment_method: paymentMethod,
        notes: 'Commercial ledger balance credit',
      });
      toast.show('Payment successfully credited to customer ledger.', 'emerald');
      setPaymentModal(null);
      setPaymentAmount('');
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Payment recording failed', 'rose');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Customer Master Management</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Operational customer directory, credit limits, accounts receivable ledger, and transactional statements.
          </p>
        </div>

        <div className="toolbar">
          <button className="btn sm primary" onClick={handleOpenAdd}>
            <Plus size={14} />
            <span>New Customer Account</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="card" style={{ padding: '16px 20px' }}>
        <div className="toolbar">
          <div className="search">
            <Search size={15} />
            <input
              type="text"
              className="input"
              placeholder="Search by name, phone, email, or GSTIN..."
              value={query.q}
              onChange={(e) => setQuery((prev) => ({ ...prev, q: e.target.value, page: 1 }))}
            />
          </div>

          <select
            className="select"
            style={{ width: 170 }}
            value={query.type}
            onChange={(e) => setQuery((prev) => ({ ...prev, type: e.target.value, page: 1 }))}
          >
            <option value="">All Account Types</option>
            <option value="individual">Retail / Individual</option>
            <option value="business">Commercial / B2B</option>
          </select>

          <button className="btn sm ghost" onClick={() => setQuery({ q: '', type: '', page: 1, limit: 20 })}>
            Reset
          </button>
        </div>
      </div>

      {/* Customers Table */}
      <Panel title={`Customer Accounts (${total})`} flush>
        {customers.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Customer Profile</th>
                  <th>Account Type</th>
                  <th>Contact Details</th>
                  <th>GSTIN</th>
                  <th className="num">Credit Limit</th>
                  <th className="num">Outstanding Balance</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="cell-main">
                        <div className="avatar-emoji">👤</div>
                        <div>
                          <div className="cell-title">{c.name}</div>
                          <div className="cell-sub">{c.city ? `${c.city}, ${c.state || ''}` : 'Location unlisted'}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${c.customer_type === 'business' ? 'active' : ''}`}>
                        {c.customer_type === 'business' ? 'B2B Corporate' : 'Individual'}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontSize: 12 }}>{c.phone || 'No phone'}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.email || 'No email'}</div>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                      {c.gstin || '—'}
                    </td>
                    <td className="num" style={{ fontFamily: 'var(--font-mono)' }}>
                      {money(c.credit_limit || 0)}
                    </td>
                    <td className="num" style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', color: (c.outstanding || 0) > 0 ? 'var(--rose)' : 'inherit' }}>
                      {money(c.outstanding || 0)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button className="btn sm" onClick={() => handleViewStatement(c.id)} title="View Financial Statement">
                          <FileText size={13} />
                          <span>Statement</span>
                        </button>
                        <button className="btn sm primary" onClick={() => { setPaymentModal(c); setPaymentAmount(String(c.outstanding || '')); }} title="Receive Payment">
                          <CreditCard size={13} />
                          <span>Pay</span>
                        </button>
                        <button className="btn sm icon ghost" onClick={() => handleOpenEdit(c)} title="Edit Account">
                          <Pencil size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Users size={32} />}
            title="No Customers Found"
            sub="Register customers to maintain order history, B2B credit accounts, and receivables."
            action={
              <button className="btn sm primary" onClick={handleOpenAdd}>
                <Plus size={13} />
                <span>Create Customer</span>
              </button>
            }
          />
        )}
      </Panel>

      {/* Customer Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCustomer ? 'Update Customer Profile' : 'Register New Customer'}
        sub="Provide contact information, billing addresses, and credit preferences."
        size="md"
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)} disabled={isSubmitting}>
              Cancel
            </button>
            <button className="btn primary" onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingCustomer ? 'Update Account' : 'Register Account'}
            </button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field span-2">
            <label className="label">Full Legal / Trading Name *</label>
            <input
              type="text"
              required
              className="input"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Ramesh Fabrics Pvt Ltd"
            />
          </div>

          <div className="field">
            <label className="label">Account Type</label>
            <select
              className="select"
              value={form.customer_type}
              onChange={(e) => setForm((p) => ({ ...p, customer_type: e.target.value }))}
            >
              <option value="individual">Individual / Retail</option>
              <option value="business">Commercial / B2B</option>
            </select>
          </div>

          <div className="field">
            <label className="label">GSTIN (for B2B invoicing)</label>
            <input
              type="text"
              className="input"
              value={form.gstin}
              onChange={(e) => setForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))}
              placeholder="e.g. 29AAAAA0000A1Z5"
            />
          </div>

          <div className="field">
            <label className="label">Phone Number</label>
            <input
              type="text"
              className="input"
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              placeholder="+91..."
            />
          </div>

          <div className="field">
            <label className="label">Email Address</label>
            <input
              type="email"
              className="input"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            />
          </div>

          <div className="field span-2">
            <label className="label">Billing Address</label>
            <input
              type="text"
              className="input"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
            />
          </div>

          <div className="field">
            <label className="label">City</label>
            <input
              type="text"
              className="input"
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
            />
          </div>

          <div className="field">
            <label className="label">Credit Limit (₹)</label>
            <input
              type="number"
              className="input"
              value={form.credit_limit}
              onChange={(e) => setForm((p) => ({ ...p, credit_limit: e.target.value }))}
            />
          </div>
        </form>
      </Modal>

      {/* Customer Financial Statement Modal */}
      <Modal
        open={Boolean(statementData)}
        onClose={() => setStatementData(null)}
        title={`Account Statement: ${statementData?.customer?.name}`}
        sub="Complete financial ledger timeline of invoiced orders and received payments."
        size="lg"
        footer={
          <button className="btn" onClick={() => setStatementData(null)}>
            Close Statement
          </button>
        }
      >
        {statementData ? (
          <div>
            <div className="stats-grid" style={{ marginBottom: 16 }}>
              <div className="stat" style={{ padding: 12 }}>
                <div className="stat-label">Total Invoiced</div>
                <div className="stat-value">{money(statementData.summary.total_invoiced)}</div>
              </div>
              <div className="stat" style={{ padding: 12 }}>
                <div className="stat-label">Total Received</div>
                <div className="stat-value">{money(statementData.summary.total_paid)}</div>
              </div>
              <div className="stat" style={{ padding: 12 }}>
                <div className="stat-label">Net Outstanding</div>
                <div className="stat-value" style={{ color: statementData.summary.current_outstanding > 0 ? 'var(--rose)' : 'inherit' }}>
                  {money(statementData.summary.current_outstanding)}
                </div>
              </div>
            </div>

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Document</th>
                    <th>Type</th>
                    <th className="num">Debit (Invoice)</th>
                    <th className="num">Credit (Payment)</th>
                    <th className="num">Running Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {statementData.entries.map((entry, idx) => (
                    <tr key={idx}>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{dateTime(entry.date)}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{entry.doc_number}</td>
                      <td>
                        <span className={`badge ${entry.doc_type === 'invoice' ? 'warning' : 'active'}`}>
                          {entry.doc_type?.toUpperCase()}
                        </span>
                      </td>
                      <td className="num">{entry.debit > 0 ? money(entry.debit) : '—'}</td>
                      <td className="num">{entry.credit > 0 ? money(entry.credit) : '—'}</td>
                      <td className="num" style={{ fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                        {money(entry.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(paymentModal)}
        onClose={() => setPaymentModal(null)}
        title="Record Customer Payment"
        sub={`Receiving funds from ${paymentModal?.name}`}
        size="sm"
        footer={
          <>
            <button className="btn" onClick={() => setPaymentModal(null)} disabled={isSubmitting}>
              Cancel
            </button>
            <button className="btn primary" onClick={handleRecordPayment} disabled={isSubmitting}>
              {isSubmitting ? 'Processing...' : 'Confirm Receipt'}
            </button>
          </>
        }
      >
        <form onSubmit={handleRecordPayment} className="form-grid">
          <div className="field span-2">
            <label className="label">Payment Amount (₹) *</label>
            <input
              type="number"
              step="0.01"
              required
              className="input"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              placeholder="0.00"
            />
          </div>

          <div className="field span-2">
            <label className="label">Payment Mode</label>
            <select
              className="select"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
            >
              <option value="bank">Bank Transfer (NEFT / RTGS)</option>
              <option value="upi">UPI / Instant Transfer</option>
              <option value="card">Credit / Debit Card</option>
              <option value="cash">Cash</option>
              <option value="cheque">Cheque</option>
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
}
