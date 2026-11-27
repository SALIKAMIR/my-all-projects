import { useState } from 'react';
import { AlertTriangle, Mail, MapPin, Package, Pencil, Phone, Plus, Search, Trash2, Truck, Wallet } from 'lucide-react';

const INDIAN_STATES = [
  { value: '', label: '— select state —' },
  { value: 'Andhra Pradesh', label: 'Andhra Pradesh' },
  { value: 'Arunachal Pradesh', label: 'Arunachal Pradesh' },
  { value: 'Assam', label: 'Assam' },
  { value: 'Bihar', label: 'Bihar' },
  { value: 'Chhattisgarh', label: 'Chhattisgarh' },
  { value: 'Goa', label: 'Goa' },
  { value: 'Gujarat', label: 'Gujarat' },
  { value: 'Haryana', label: 'Haryana' },
  { value: 'Himachal Pradesh', label: 'Himachal Pradesh' },
  { value: 'Jharkhand', label: 'Jharkhand' },
  { value: 'Karnataka', label: 'Karnataka' },
  { value: 'Kerala', label: 'Kerala' },
  { value: 'Madhya Pradesh', label: 'Madhya Pradesh' },
  { value: 'Maharashtra', label: 'Maharashtra' },
  { value: 'Manipur', label: 'Manipur' },
  { value: 'Meghalaya', label: 'Meghalaya' },
  { value: 'Mizoram', label: 'Mizoram' },
  { value: 'Nagaland', label: 'Nagaland' },
  { value: 'Odisha', label: 'Odisha' },
  { value: 'Punjab', label: 'Punjab' },
  { value: 'Rajasthan', label: 'Rajasthan' },
  { value: 'Sikkim', label: 'Sikkim' },
  { value: 'Tamil Nadu', label: 'Tamil Nadu' },
  { value: 'Telangana', label: 'Telangana' },
  { value: 'Tripura', label: 'Tripura' },
  { value: 'Uttar Pradesh', label: 'Uttar Pradesh' },
  { value: 'Uttarakhand', label: 'Uttarakhand' },
  { value: 'West Bengal', label: 'West Bengal' },
  { value: 'Andaman and Nicobar Islands', label: 'Andaman & Nicobar' },
  { value: 'Chandigarh', label: 'Chandigarh (UT)' },
  { value: 'Dadra and Nagar Haveli', label: 'Dadra & Nagar Haveli (UT)' },
  { value: 'Delhi', label: 'Delhi (NCT)' },
  { value: 'Jammu and Kashmir', label: 'Jammu & Kashmir (UT)' },
  { value: 'Ladakh', label: 'Ladakh (UT)' },
  { value: 'Lakshadweep', label: 'Lakshadweep (UT)' },
  { value: 'Puducherry', label: 'Puducherry (UT)' },
];
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { money, int, dateOnly } from '../lib/format';
import { useToast } from '../components/Toast';
import { Badge, Empty, ErrorNote, Field, Modal, Panel, SkeletonRows } from '../components/ui';
import PageHeader from '../components/layout/PageHeader';
import type { Product, Purchase, Supplier } from '../types';

type Draft = {
  name: string;
  contact_name: string;
  email: string;
  phone: string;
  address: string;
  pincode: string;
  state: string;
  gstin: string;
  notes: string;
};

const emptyDraft: Draft = { name: '', contact_name: '', email: '', phone: '', address: '', pincode: '', state: '', gstin: '', notes: '' };

const TONES = ['cyan', 'violet', 'magenta', 'emerald', 'amber', 'blue', 'rose'] as const;

export default function Suppliers() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [detail, setDetail] = useState<(Supplier & { products: Product[]; purchases: Purchase[] }) | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, reload } = useApi(() => api.suppliers(search), [search]);

  const openCreate = () => {
    setEditing(null);
    setDraft({ ...emptyDraft });
  };

  const openEdit = (supplier: Supplier) => {
    setEditing(supplier);
    setDraft({
      name: supplier.name,
      contact_name: supplier.contact_name ?? '',
      email: supplier.email ?? '',
      phone: supplier.phone ?? '',
      address: supplier.address ?? '',
      pincode: supplier.pincode ?? '',
      state: supplier.state ?? '',
      gstin: supplier.gstin ?? '',
      notes: supplier.notes ?? '',
    });
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      toast.push('Supplier name is required', 'error');
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        await api.updateSupplier(editing.id, draft);
        toast.push(`${draft.name} updated`);
      } else {
        await api.createSupplier(draft);
        toast.push(`${draft.name} added to the network`);
      }
      setDraft(null);
      setEditing(null);
      reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.deleteSupplier(deleteTarget.id);
      toast.push(`${deleteTarget.name} removed`, 'info');
      setDeleteTarget(null);
      reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openDetail = async (supplier: Supplier) => {
    try {
      setDetail(await api.supplier(supplier.id));
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not load supplier', 'error');
    }
  };

  const items = data?.items ?? [];
  const totalSpend = items.reduce((sum, s) => sum + (s.spend ?? 0), 0);
  const totalSkus = items.reduce((sum, s) => sum + (s.product_count ?? 0), 0);

  return (
    <div className="page">
      <PageHeader
        title="Supplier Network"
        description="Partners, contacts, stock linkage and received spend across the procurement base."
      />
      <div className="stats-grid">
        <div className="stat tone-blue">
          <div className="stat-head">
            <div className="stat-icon"><Truck size={16} /></div>
            <span className="stat-label">Suppliers</span>
          </div>
          <div className="stat-value">{int(items.length)}<small>partners</small></div>
          <div className="stat-foot"><span className="stat-sub">{int(totalSkus)} linked SKUs</span></div>
        </div>
        <div className="stat tone-emerald">
          <div className="stat-head">
            <div className="stat-icon"><Wallet size={16} /></div>
            <span className="stat-label">Received spend</span>
          </div>
          <div className="stat-value">{money(totalSpend, true)}</div>
          <div className="stat-foot"><span className="stat-sub">across received orders</span></div>
        </div>
        <div className="stat tone-amber">
          <div className="stat-head">
            <div className="stat-icon"><AlertTriangle size={16} /></div>
            <span className="stat-label">Needs attention</span>
          </div>
          <div className="stat-value">{int(items.reduce((sum, s) => sum + (s.attention_count ?? 0), 0))}</div>
          <div className="stat-foot"><span className="stat-sub">low or depleted SKUs</span></div>
        </div>
      </div>

      <Panel
        title="Supplier network"
        sub="partners, contacts and order history"
        tone="blue"
        actions={
          <div className="row">
            <div className="search" style={{ width: 240 }}>
              <Search size={15} />
              <input className="input" placeholder="Search suppliers…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <button className="btn sm primary" onClick={openCreate}><Plus size={15} /> New supplier</button>
          </div>
        }
      >
        {error ? <ErrorNote message={error} onRetry={reload} /> : null}
        {loading && !data ? <SkeletonRows rows={3} height={140} /> : null}
        {data && items.length === 0 ? (
          <Empty icon={<Truck size={20} />} title="No suppliers found" sub="Add a partner to start tracking orders." />
        ) : null}

        <div className="card-grid">
          {items.map((supplier, index) => (
            <div className={`product-card tone-${TONES[index % TONES.length]}`} key={supplier.id}>
              <div className="pc-top">
                <div className="pc-emoji" style={{ fontSize: 18 }}>
                  <Truck size={19} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="pc-name" style={{ WebkitLineClamp: 2 }}>{supplier.name}</div>
                  <div className="pc-sku">{supplier.contact_name || 'no contact'}</div>
                </div>
              </div>

              <div className="pc-rows" style={{ gap: 6 }}>
                {supplier.email ? (
                  <div className="pc-row" style={{ fontSize: 11.5 }}>
                    <span className="row" style={{ gap: 6 }}><Mail size={12} /> {supplier.email}</span>
                  </div>
                ) : null}
                {supplier.phone ? (
                  <div className="pc-row" style={{ fontSize: 11.5 }}>
                    <span className="row" style={{ gap: 6 }}><Phone size={12} /> {supplier.phone}</span>
                  </div>
                ) : null}
                {supplier.address ? (
                  <div className="pc-row" style={{ fontSize: 11.5 }}>
                    <span className="row" style={{ gap: 6, minWidth: 0 }}>
                      <MapPin size={12} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{supplier.address}</span>
                    </span>
                  </div>
                ) : null}
                {supplier.state ? (
                  <div className="pc-row" style={{ fontSize: 11.5 }}>
                    <span className="row" style={{ gap: 6 }}><MapPin size={12} /> {supplier.state} · {supplier.pincode || ''}</span>
                  </div>
                ) : null}
              </div>

              <div className="pc-meta">
                <span className="chip"><Package size={11} /> <b>{supplier.product_count}</b> sku</span>
                <span className="chip">orders <b>{supplier.order_count}</b></span>
                {supplier.attention_count ? <Badge tone="amber">{supplier.attention_count} low</Badge> : null}
              </div>

              <div className="pc-rows">
                <div className="pc-row"><span>Stock value</span><b>{money(supplier.stock_value ?? 0, true)}</b></div>
                <div className="pc-row"><span>Received spend</span><b>{money(supplier.spend ?? 0, true)}</b></div>
              </div>

              <div className="pc-foot">
                <button className="btn sm tone" onClick={() => openDetail(supplier)}>View profile</button>
                <button className="btn icon sm ghost" onClick={() => openEdit(supplier)} title="Edit"><Pencil size={13} /></button>
                <button className="btn icon sm ghost" onClick={() => setDeleteTarget(supplier)} title="Delete"><Trash2 size={13} /></button>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Modal
        open={!!draft}
        onClose={() => { setDraft(null); setEditing(null); }}
        title={editing ? `Edit ${editing.name}` : 'New supplier'}
        sub="contact and delivery details"
        footer={
          <>
            <button className="btn ghost" onClick={() => { setDraft(null); setEditing(null); }}>Cancel</button>
            <button className="btn primary" style={{ marginLeft: 'auto' }} onClick={save} disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create supplier'}
            </button>
          </>
        }
      >
        {draft ? (
          <div className="form-grid">
            <Field label="Company name" span>
              <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </Field>
            <Field label="Contact person">
              <input className="input" value={draft.contact_name} onChange={(e) => setDraft({ ...draft, contact_name: e.target.value })} />
            </Field>
            <Field label="Email">
              <input className="input" type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
            </Field>
            <Field label="Phone">
              <input className="input" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
            </Field>
            <Field label="Address">
              <input className="input" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
            </Field>
            <div className="form-grid">
              <Field label="Pincode">
                <input className="input" value={draft.pincode} placeholder="641605" onChange={(e) => setDraft({ ...draft, pincode: e.target.value })} />
              </Field>
              <Field label="State">
                <select className="select" value={draft.state} onChange={(e) => setDraft({ ...draft, state: e.target.value })}>
                  <option value="">— select —</option>
                  {INDIAN_STATES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="GSTIN">
              <input className="input" value={draft.gstin} placeholder="33AAAAA0000A1Z5" onChange={(e) => setDraft({ ...draft, gstin: e.target.value })} />
            </Field>
            <Field label="Notes" span>
              <textarea className="textarea" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            </Field>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.name ?? ''}
        sub={detail ? `${detail.contact_name || 'No contact'} · ${detail.email || 'no email'} · ${detail.phone || 'no phone'}` : ''}
        size="lg"
        footer={<button className="btn ghost" style={{ marginLeft: 'auto' }} onClick={() => setDetail(null)}>Close</button>}
      >
        {detail ? (
          <>
            <div className="spread">
              <div className="chip">Products <b>{detail.products.length}</b></div>
              <div className="chip">Stock value <b>{money(detail.products.reduce((s, p) => s + p.stock * p.cost_price, 0), true)}</b></div>
              <div className="chip">Orders <b>{detail.purchases.length}</b></div>
              {detail.gstin ? <div className="chip">GSTIN <b style={{ fontFamily: 'var(--mono)' }}>{detail.gstin}</b></div> : null}
            </div>
            {detail.address ? (
              <div className="chip" style={{ alignItems: 'flex-start', gap: 6 }}>
                <MapPin size={11} /> <span style={{ fontSize: 11.5 }}>{detail.address}{detail.state ? ', ' + detail.state : ''}{detail.pincode ? ' ' + detail.pincode : ''}</span>
              </div>
            ) : null}
            <div className="table-wrap" style={{ maxHeight: 250, overflowY: 'auto' }}>
              <table className="table">
                <thead><tr><th>Product</th><th className="num">Stock</th><th className="num">Reorder</th><th className="num">Cost</th><th className="num">Value</th></tr></thead>
                <tbody>
                  {detail.products.map((product) => (
                    <tr key={product.id}>
                      <td>
                        <div className="cell-main">
                          <div className="avatar-emoji" style={{ width: 28, height: 28, fontSize: 13 }}>{product.emoji}</div>
                          <div>
                            <div className="cell-title" style={{ maxWidth: 260 }}>{product.name}</div>
                            <div className="cell-sub">{product.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="num">{product.stock}</td>
                      <td className="num muted">{product.reorder_level}</td>
                      <td className="num">{money(product.cost_price)}</td>
                      <td className="num strong">{money(product.stock * product.cost_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {detail.purchases.length ? (
              <div className="table-wrap" style={{ maxHeight: 200, overflowY: 'auto' }}>
                <table className="table">
                  <thead><tr><th>Purchase order</th><th>Status</th><th>Created</th><th className="num">Total</th></tr></thead>
                  <tbody>
                    {detail.purchases.map((order) => (
                      <tr key={order.id}>
                        <td className="mono">{order.po_number}</td>
                        <td><Badge tone={order.status === 'received' ? 'emerald' : order.status === 'pending' ? 'amber' : 'rose'}>{order.status}</Badge></td>
                        <td className="dim">{dateOnly(order.created_at)}</td>
                        <td className="num strong">{money(order.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {detail.notes ? <p className="muted" style={{ fontSize: 12.5 }}>{detail.notes}</p> : null}
          </>
        ) : null}
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Remove supplier"
        sub="products stay in the catalog without a supplier"
        size="sm"
        footer={
          <>
            <button className="btn ghost" onClick={() => setDeleteTarget(null)}>Cancel</button>
            <button className="btn danger" style={{ marginLeft: 'auto' }} onClick={confirmDelete} disabled={busy}>
              {busy ? 'Removing…' : 'Remove supplier'}
            </button>
          </>
        }
      >
        <p className="muted" style={{ fontSize: 13 }}>
          Remove <b style={{ color: 'var(--text)' }}>{deleteTarget?.name}</b> from the supplier network?
        </p>
      </Modal>
    </div>
  );
}
