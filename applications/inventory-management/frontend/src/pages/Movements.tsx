import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Download, Plus, Search } from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { dateTime, downloadCsv, int } from '../lib/format';
import { useToast } from '../components/Toast';
import { Panel, Modal, Stat, EmptyState } from '../components/ui';

export default function Movements() {
  const toast = useToast();
  const [filters, setFilters] = useState<{ q: string; type: string; product_id?: number }>({ q: '', type: '' });
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [form, setForm] = useState({
    product_id: '',
    warehouse_id: '',
    type: 'in' as 'in' | 'out',
    quantity: '10',
    reason: '',
    reference: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data, refresh } = useApi(
    () => api.movements({ ...filters, limit: 100 }),
    [filters.q, filters.type, filters.product_id]
  );
  const { data: productList } = useApi(() => api.products({ limit: 250 }));
  const { data: warehouses } = useApi(() => api.warehouses({ limit: 50 }));

  useEffect(() => {
    if (!recordModalOpen || form.warehouse_id || !warehouses?.items?.length) return;
    setForm((prev) => ({ ...prev, warehouse_id: String(warehouses.items[0].id) }));
  }, [recordModalOpen, warehouses, form.warehouse_id]);

  const items = data?.items || [];
  const summary = data?.summary;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.product_id) {
      toast.show('Please select a product SKU.', 'warning');
      return;
    }

    const qtyNumber = Number(form.quantity);
    if (!qtyNumber || qtyNumber <= 0) {
      toast.show('Quantity must be greater than zero.', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const adjustmentQty = form.type === 'out' ? -qtyNumber : qtyNumber;
      await api.adjustMovement({
        product_id: Number(form.product_id),
        warehouse_id: form.warehouse_id ? Number(form.warehouse_id) : undefined,
        quantity: adjustmentQty,
        reason: form.reason.trim() || 'Manual stock adjustment ledger entry',
        reference: form.reference.trim(),
        actor: 'inventory_manager',
      });

      toast.show('Stock movement ledger entry posted.', 'emerald');
      setRecordModalOpen(false);
      setForm({ product_id: '', warehouse_id: '', type: 'in', quantity: '10', reason: '', reference: '' });
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Movement recording failed', 'rose');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExport = () => {
    if (!items.length) return;
    const exportData = items.map((m) => ({
      Timestamp: m.created_at,
      Product: m.product_name,
      SKU: m.sku,
      Direction: m.type,
      Quantity: m.quantity,
      Reason: m.reason,
      Reference: m.reference,
      Operator: m.actor,
    }));
    downloadCsv(exportData, `stock-ledger-${new Date().toISOString().slice(0, 10)}.csv`);
    toast.show('Ledger export generated.', 'cyan');
  };

  return (
    <div className="page">
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Stock Movement Ledger</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Immutable transactional inventory ledger tracking Stock IN, OUT, Transfer, and Reconciliations.
          </p>
        </div>

        <div className="toolbar">
          <button className="btn sm" onClick={handleExport}>
            <Download size={14} />
            <span>Export Ledger CSV</span>
          </button>
          <button className="btn sm primary" onClick={() => setRecordModalOpen(true)}>
            <Plus size={14} />
            <span>Record Adjustment</span>
          </button>
        </div>
      </div>

      {/* Movement Summary Cards */}
      <div className="stats-grid">
        <Stat
          label="Total Ledger Entries"
          value={int(summary?.entries || 0)}
          sub="Recorded ledger transactions"
          icon={<ArrowLeftRight size={18} />}
        />
        <Stat
          label="Inbound Units"
          value={`+${int(summary?.units_in || 0)}`}
          sub="Received via POs and returns"
          icon={<ArrowDownLeft size={18} />}
        />
        <Stat
          label="Outbound Units"
          value={`-${int(summary?.units_out || 0)}`}
          sub="Deducted via POS & transfers"
          icon={<ArrowUpRight size={18} />}
        />
      </div>

      {/* Filter and Search Bar */}
      <div className="card" style={{ padding: '16px 20px' }}>
        <div className="toolbar">
          <div className="search">
            <Search size={15} />
            <input
              type="text"
              className="input"
              placeholder="Search by product, SKU, reference or reason..."
              value={filters.q}
              onChange={(e) => setFilters((prev) => ({ ...prev, q: e.target.value }))}
            />
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select
              className="select"
              style={{ width: 160 }}
              value={filters.type}
              onChange={(e) => setFilters((prev) => ({ ...prev, type: e.target.value }))}
            >
              <option value="">All Movement Types</option>
              <option value="in">Inbound (Stock IN)</option>
              <option value="out">Outbound (Stock OUT)</option>
              <option value="adjustment">Adjustments</option>
              <option value="transfer">Transfers</option>
            </select>

            <button className="btn sm ghost" onClick={() => setFilters({ q: '', type: '' })}>
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <Panel title="Audit Trail Ledger Records" flush>
        {items.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Product Details</th>
                  <th>Type</th>
                  <th className="num">Quantity</th>
                  <th>Reason & Description</th>
                  <th>Reference</th>
                  <th>Operator</th>
                </tr>
              </thead>
              <tbody>
                {items.map((m) => (
                  <tr key={m.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {dateTime(m.created_at)}
                    </td>
                    <td>
                      <div className="cell-main">
                        <div>
                          <div className="cell-title">{m.product_name}</div>
                          <div className="cell-sub">{m.sku}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${m.quantity > 0 ? 'active' : 'danger'}`}>
                        {m.type?.toUpperCase()}
                      </span>
                    </td>
                    <td className="num" style={{ fontWeight: 700, fontSize: 14, color: m.quantity > 0 ? 'var(--teal)' : 'var(--rose)' }}>
                      {m.quantity > 0 ? `+${m.quantity}` : m.quantity} {m.unit}
                    </td>
                    <td style={{ color: 'var(--text-main)', maxWidth: 300 }}>{m.reason}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
                      {m.reference || '—'}
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {m.actor || 'system'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<ArrowLeftRight size={32} />}
            title="No Movement Records"
            sub="No matching stock movement logs found for the selected criteria."
          />
        )}
      </Panel>

      {/* Manual Stock Adjustment Modal */}
      <Modal
        open={recordModalOpen}
        onClose={() => setRecordModalOpen(false)}
        title="Record Stock Ledger Adjustment"
        sub="All stock adjustments post immutable entries to the inventory ledger."
        size="md"
        footer={
          <>
            <button className="btn" onClick={() => setRecordModalOpen(false)} disabled={isSubmitting}>
              Cancel
            </button>
            <button className="btn primary" onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Posting Ledger...' : 'Post Stock Adjustment'}
            </button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field span-2">
            <label className="label">Product SKU *</label>
            <select
              className="select"
              required
              value={form.product_id}
              onChange={(e) => setForm((prev) => ({ ...prev, product_id: e.target.value }))}
            >
              <option value="">Select product to adjust...</option>
              {productList?.items?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — In Stock: {p.stock} {p.unit}
                </option>
              ))}
            </select>
          </div>

          <div className="field span-2">
            <label className="label">Warehouse *</label>
            <select
              className="select"
              required
              value={form.warehouse_id}
              onChange={(e) => setForm((prev) => ({ ...prev, warehouse_id: e.target.value }))}
            >
              {(warehouses?.items ?? []).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="label">Movement Direction</label>
            <select
              className="select"
              value={form.type}
              onChange={(e) => setForm((prev) => ({ ...prev, type: e.target.value as 'in' | 'out' }))}
            >
              <option value="in">Stock IN (Increase on hand)</option>
              <option value="out">Stock OUT (Decrease on hand)</option>
            </select>
          </div>

          <div className="field">
            <label className="label">Quantity *</label>
            <input
              type="number"
              min="1"
              required
              className="input"
              value={form.quantity}
              onChange={(e) => setForm((prev) => ({ ...prev, quantity: e.target.value }))}
            />
          </div>

          <div className="field span-2">
            <label className="label">Reason / Justification *</label>
            <input
              type="text"
              required
              className="input"
              value={form.reason}
              onChange={(e) => setForm((prev) => ({ ...prev, reason: e.target.value }))}
              placeholder="e.g. Physical audit recount, damaged goods write-off, receipt discrepancy"
            />
          </div>

          <div className="field span-2">
            <label className="label">External Audit Reference</label>
            <input
              type="text"
              className="input"
              value={form.reference}
              onChange={(e) => setForm((prev) => ({ ...prev, reference: e.target.value }))}
              placeholder="e.g. AUDIT-2026-Q4 or DOC-4921"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
