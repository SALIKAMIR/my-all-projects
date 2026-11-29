import { useEffect, useMemo, useState } from 'react';
import { Ban, Check, ClipboardList, Eye, PackageCheck, Plus, Trash2, Truck } from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { dateOnly, money, int } from '../lib/format';
import { useToast } from '../components/Toast';
import { Badge, Empty, ErrorNote, Field, Modal, Panel, SkeletonRows } from '../components/ui';
import PageHeader from '../components/layout/PageHeader';
import type { Purchase } from '../types';

type DraftLine = { product_id: string; quantity: string; unit_cost: string };

const statusTone = (status: string) => (status === 'received' ? 'emerald' : status === 'pending' ? 'amber' : 'rose');

export default function Purchases() {
  const toast = useToast();
  const [tab, setTab] = useState('');
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<{ supplier_id: string; warehouse_id: string; expected_date: string; notes: string; lines: DraftLine[] }>({
    supplier_id: '',
    warehouse_id: '',
    expected_date: '',
    notes: '',
    lines: [{ product_id: '', quantity: '1', unit_cost: '0' }],
  });
  const [viewing, setViewing] = useState<Purchase | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, reload } = useApi(() => api.purchases(tab), [tab]);
  const { data: suppliers } = useApi(() => api.suppliers(), []);
  const { data: products } = useApi(() => api.products({ limit: 200, sort: 'name' }), []);
  const { data: warehouses } = useApi(() => api.warehouses({ limit: 50 }), []);

  const productList = products?.items ?? [];

  useEffect(() => {
    if (!creating || draft.warehouse_id || !warehouses?.items?.length) return;
    setDraft((prev) => ({ ...prev, warehouse_id: String(warehouses.items[0].id) }));
  }, [creating, warehouses, draft.warehouse_id]);

  const draftTotal = useMemo(
    () => draft.lines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unit_cost) || 0), 0),
    [draft.lines],
  );

  const setLine = (index: number, patch: Partial<DraftLine>) => {
    setDraft((prev) => ({
      ...prev,
      lines: prev.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    }));
  };

  const pickProduct = (index: number, productId: string) => {
    const product = productList.find((p) => String(p.id) === productId);
    setLine(index, { product_id: productId, unit_cost: product ? String(product.cost_price) : '0' });
  };

  const submit = async () => {
    if (!draft.supplier_id) {
      toast.push('Choose a supplier for this order', 'error');
      return;
    }
    const lines = draft.lines.filter((line) => line.product_id && Number(line.quantity) > 0);
    if (!lines.length) {
      toast.push('Add at least one product line', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.createPurchase({
        supplier_id: Number(draft.supplier_id),
        warehouse_id: draft.warehouse_id ? Number(draft.warehouse_id) : undefined,
        expected_date: draft.expected_date,
        notes: draft.notes,
        items: lines.map((line) => ({
          product_id: Number(line.product_id),
          quantity: Number(line.quantity),
          unit_cost: Number(line.unit_cost),
        })),
      });
      toast.push('Purchase order created');
      setCreating(false);
      setDraft({ supplier_id: '', warehouse_id: '', expected_date: '', notes: '', lines: [{ product_id: '', quantity: '1', unit_cost: '0' }] });
      reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not create order', 'error');
    } finally {
      setBusy(false);
    }
  };

  const receive = async (order: Purchase) => {
    setBusy(true);
    try {
      await api.receivePurchase(order.id);
      toast.push(`${order.po_number} received — stock updated`);
      reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not receive order', 'error');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (order: Purchase) => {
    setBusy(true);
    try {
      await api.cancelPurchase(order.id);
      toast.push(`${order.po_number} cancelled`, 'info');
      reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not cancel order', 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (order: Purchase) => {
    setBusy(true);
    try {
      await api.deletePurchase(order.id);
      toast.push(`${order.po_number} deleted`, 'info');
      reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not delete order', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openOrder = async (order: Purchase) => {
    try {
      setViewing(await api.purchase(order.id));
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not load order', 'error');
    }
  };

  return (
    <div className="page">
      <PageHeader
        title="Procurement & Purchase Orders"
        description="Draft, receive and reconcile purchase orders across the supplier network."
      />
      <div className="stats-grid">
        <div className="stat tone-amber">
          <div className="stat-head">
            <div className="stat-icon"><ClipboardList size={16} /></div>
            <span className="stat-label">Open orders</span>
          </div>
          <div className="stat-value">{int(data?.summary.pending ?? 0)}</div>
          <div className="stat-foot"><span className="stat-sub">waiting for stock to arrive</span></div>
        </div>
        <div className="stat tone-violet">
          <div className="stat-head">
            <div className="stat-icon"><Truck size={16} /></div>
            <span className="stat-label">Committed spend</span>
          </div>
          <div className="stat-value">{money(data?.summary.pending_value ?? 0, true)}</div>
          <div className="stat-foot"><span className="stat-sub">pending order value</span></div>
        </div>
        <div className="stat tone-emerald">
          <div className="stat-head">
            <div className="stat-icon"><PackageCheck size={16} /></div>
            <span className="stat-label">Received value</span>
          </div>
          <div className="stat-value">{money(data?.summary.received_value ?? 0, true)}</div>
          <div className="stat-foot"><span className="stat-sub">{int(data?.summary.total ?? 0)} orders total</span></div>
        </div>
      </div>

      <Panel
        title="Purchase orders"
        sub="purchase orders and receiving stock"
        tone="amber"
        flush
        actions={
          <button className="btn sm primary" onClick={() => setCreating(true)}><Plus size={15} /> New order</button>
        }
      >
        <div style={{ padding: '0 18px' }}>
          <div className="tabs">
            {[
              { key: '', label: 'All orders' },
              { key: 'pending', label: 'Pending' },
              { key: 'received', label: 'Received' },
              { key: 'cancelled', label: 'Cancelled' },
            ].map((option) => (
              <button key={option.key} className={`tab${tab === option.key ? ' active' : ''}`} onClick={() => setTab(option.key)}>
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ padding: 18 }}>
          {error ? <ErrorNote message={error} onRetry={reload} /> : null}
          {loading && !data ? <SkeletonRows rows={5} height={46} /> : null}
          {data && data.items.length === 0 ? (
            <Empty
              icon={<ClipboardList size={20} />}
              title="No purchase orders in this view"
              action={<button className="btn sm primary" onClick={() => setCreating(true)}><Plus size={14} /> New order</button>}
            />
          ) : null}
          {data && data.items.length > 0 ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Supplier</th>
                    <th>Status</th>
                    <th>Expected</th>
                    <th className="num">Lines</th>
                    <th className="num">Units</th>
                    <th className="num">Total</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <div className="mono strong">{order.po_number}</div>
                        <div className="cell-sub">{dateOnly(order.created_at)}</div>
                      </td>
                      <td>
                        <div>{order.supplier_name ?? '—'}</div>
                        {order.warehouse_name ? <div className="cell-sub">→ {order.warehouse_name}</div> : null}
                      </td>
                      <td><Badge tone={statusTone(order.status)}>{order.status}</Badge></td>
                      <td className="muted">{order.expected_date ?? '—'}</td>
                      <td className="num">{order.line_count}</td>
                      <td className="num">{order.units}</td>
                      <td className="num strong">{money(order.total)}</td>
                      <td>
                        <div className="row" style={{ justifyContent: 'flex-end' }}>
                          {order.status === 'pending' ? (
                            <>
                              <button className="btn sm tone" onClick={() => receive(order)} disabled={busy}>
                                <Check size={13} /> Receive
                              </button>
                              <button className="btn icon sm ghost" onClick={() => cancel(order)} title="Cancel"><Ban size={13} /></button>
                            </>
                          ) : null}
                          <button className="btn icon sm ghost" onClick={() => openOrder(order)} title="View"><Eye size={13} /></button>
                          <button className="btn icon sm ghost" onClick={() => remove(order)} title="Delete"><Trash2 size={13} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </Panel>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New purchase order"
        sub="receive stock automatically when the order arrives"
        size="lg"
        footer={
          <>
            <span className="mono" style={{ fontSize: 13 }}>
              Total <b>{money(draftTotal)}</b>
            </span>
            <button className="btn ghost" style={{ marginLeft: 'auto' }} onClick={() => setCreating(false)}>Cancel</button>
            <button className="btn primary" onClick={submit} disabled={busy}>{busy ? 'Creating…' : 'Create order'}</button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Supplier">
            <select className="select" value={draft.supplier_id} onChange={(e) => setDraft({ ...draft, supplier_id: e.target.value })}>
              <option value="">Select supplier…</option>
              {(suppliers?.items ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.name}{s.gstin ? ' · ' + s.gstin : ''}</option>
              ))}
            </select>
          </Field>
          <Field label="Receiving warehouse">
            <select className="select" value={draft.warehouse_id} onChange={(e) => setDraft({ ...draft, warehouse_id: e.target.value })}>
              <option value="">Default warehouse</option>
              {(warehouses?.items ?? []).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>
              ))}
            </select>
          </Field>
          <Field label="Expected delivery">
            <input className="input" type="date" value={draft.expected_date} onChange={(e) => setDraft({ ...draft, expected_date: e.target.value })} />
          </Field>
        </div>

        <div>
          <div className="between" style={{ marginBottom: 8 }}>
            <span className="label">Line items</span>
            <button
              className="btn sm ghost"
              onClick={() => setDraft((prev) => ({ ...prev, lines: [...prev.lines, { product_id: '', quantity: '1', unit_cost: '0' }] }))}
            >
              <Plus size={13} /> Add line
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {draft.lines.map((line, index) => (
              <div key={index} className="row" style={{ gap: 8 }}>
                <select className="select" style={{ flex: 1 }} value={line.product_id} onChange={(e) => pickProduct(index, e.target.value)}>
                  <option value="">Select product…</option>
                  {productList.map((p) => (
                    <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>
                  ))}
                </select>
                <input
                  className="input line-input"
                  type="number"
                  min="1"
                  value={line.quantity}
                  onChange={(e) => setLine(index, { quantity: e.target.value })}
                  title="Quantity"
                />
                <input
                  className="input line-input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.unit_cost}
                  onChange={(e) => setLine(index, { unit_cost: e.target.value })}
                  title="Unit cost"
                />
                <div className="mono" style={{ minWidth: 80, textAlign: 'right', fontSize: 12 }}>
                  {money((Number(line.quantity) || 0) * (Number(line.unit_cost) || 0))}
                </div>
                <button
                  className="btn icon sm ghost"
                  onClick={() => setDraft((prev) => ({ ...prev, lines: prev.lines.filter((_, i) => i !== index) }))}
                  disabled={draft.lines.length === 1}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <Field label="Notes" span>
          <textarea className="textarea" value={draft.notes} placeholder="Delivery instructions, dock hours…" onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
        </Field>
      </Modal>

      <Modal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing ? `${viewing.po_number} · ${viewing.supplier_name ?? 'Supplier'}` : ''}
        sub={viewing ? `${viewing.status} · created ${dateOnly(viewing.created_at)}${viewing.received_at ? ` · received ${dateOnly(viewing.received_at)}` : ''}` : ''}
        size="lg"
        footer={
          viewing?.status === 'pending' ? (
            <button className="btn primary" style={{ marginLeft: 'auto' }} onClick={() => { receive(viewing); setViewing(null); }}>
              <Check size={15} /> Receive all stock
            </button>
          ) : (
            <button className="btn ghost" style={{ marginLeft: 'auto' }} onClick={() => setViewing(null)}>Close</button>
          )
        }
      >
        {viewing ? (
          <>
            <div className="spread">
              <div className="chip">Subtotal <b>{money(viewing.subtotal)}</b></div>
              <div className="chip">GST <b>{money(viewing.gst_total)}</b></div>
              <div className="chip">Total <b>{money(viewing.total)}</b></div>
              {viewing.supplier_gstin ? <div className="chip">Supplier GSTIN <b style={{ fontFamily: 'var(--mono)', fontSize: 10 }}>{viewing.supplier_gstin}</b></div> : null}
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Unit cost</th><th className="num">HSN</th><th className="num">Taxable</th><th className="num">GST</th><th className="num">Line</th><th className="num">On hand</th></tr></thead>
                <tbody>
                  {(viewing.items ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="cell-main">
                          <div className="avatar-emoji" style={{ width: 30, height: 30, fontSize: 14 }}>{item.emoji}</div>
                          <div>
                            <div className="cell-title">{item.name}</div>
                            <div className="cell-sub">{item.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="num">{item.quantity}</td>
                      <td className="num">{money(item.unit_cost)}</td>
                      <td className="mono dim">{item.hsn_code || '—'}</td>
                      <td className="num">{money(item.taxable_value)}</td>
                      <td className="num">{money(item.gst_amount)} @ {item.gst_rate}%</td>
                      <td className="num strong">{money(item.taxable_value + (item.gst_amount || 0))}</td>
                      <td className="num muted">{item.stock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {viewing.notes ? <p className="muted" style={{ fontSize: 12.5 }}>{viewing.notes}</p> : null}
          </>
        ) : null}
      </Modal>
    </div>
  );
}
