import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, Check, Clock, Edit, History, Package, Plus, RefreshCw,
  Search, Trash2, Truck, X, Warehouse,
} from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { useToast } from '../components/Toast';
import { Badge, Empty, ErrorNote, Field, Modal, Panel, SkeletonRows } from '../components/ui';
import PageHeader from '../components/layout/PageHeader';
import {
  dateOnly, int, money, monthLabel, relTime, round2, TONES,
} from '../lib/format';
import type { Batch, ExpiryAlert, ExpiryAlertResponse, WarehouseProductListResponse } from '../types';

type Draft = {
  batch_number: string;
  product_id: string;
  warehouse_id: string;
  quantity: string;
  mfg_date: string;
  exp_date: string;
  cost_price: string;
  supplier_id: string;
  po_number: string;
  location_bin: string;
};

const emptyDraft: Draft = {
  batch_number: '', product_id: '', warehouse_id: '',
  quantity: '0', mfg_date: '', exp_date: '', cost_price: '',
  supplier_id: '', po_number: '', location_bin: '',
};

const SEVERITY_TONE: Record<string, 'amber' | 'rose' | 'cyan' | 'blue'> = {
  critical: 'rose', warning: 'amber', info: 'cyan', acknowledged: 'blue',
};

export default function Batches() {
  const toast = useToast();
  const [query, setQuery] = useState({ q: '', product_id: '', warehouse_id: '', status: '', page: 1, limit: 24, sort: 'exp:asc' });
  const [searchInput, setSearchInput] = useState('');
  const [alertsOnly, setAlertsOnly] = useState(false);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<Batch | null>(null);
  const [saving, setSaving] = useState(false);

  const [consumeTarget, setConsumeTarget] = useState<Batch | null>(null);
  const [consumeQty, setConsumeQty] = useState('1');
  const [busy, setBusy] = useState(false);

  const [detail, setDetail] = useState<Batch | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Batch | null>(null);

  const [alertAck, setAlertAck] = useState<number | null>(null);

  const batchResult = useApi(
    () => api.batches({ q: query.q || undefined, product_id: query.product_id ? Number(query.product_id) : undefined, warehouse_id: query.warehouse_id ? Number(query.warehouse_id) : undefined, status: query.status || undefined, page: query.page, limit: query.limit, sort: query.sort }),
    [query.q, query.product_id, query.warehouse_id, query.status, query.page, query.limit, query.sort],
  );
  const alertResult = useApi(
    () => api.expiryAlerts({ page: query.page, limit: query.limit, sort: query.sort }),
    [query.page, query.limit, query.sort],
  );

  const alertsData = useApi(() => api.expiryAlerts({ page: 1, limit: 100 }), []);

  useEffect(() => {
    const id = window.setTimeout(() => setQuery((q) => ({ ...q, q: searchInput, page: 1 })), 280);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  const data = alertsOnly ? alertResult.data : batchResult.data;
  const loading = alertsOnly ? alertResult.loading : batchResult.loading;
  const error = alertsOnly ? alertResult.error : batchResult.error;
  const reload = alertsOnly ? alertResult.reload : batchResult.reload;
  const items = (data?.items ?? []);
  const total = (data?.total ?? 0);
  const pages = useMemo(() => {
    const t = (data?.pages ?? 1);
    const c = (data?.page ?? 1);
    const list: number[] = [];
    for (let i = Math.max(1, c - 2); i <= Math.min(t, c + 2); i++) list.push(i);
    return list;
  }, [data?.pages, data?.page]);

  const openCreate = (product?: { id: number; name: string; sku: string }) => {
    setEditing(null);
    setDraft({ ...emptyDraft, product_id: product ? String(product.id) : '', batch_number: product ? `${product.sku?.replace(/[^A-Z0-9]/gi, '')}-` + Date.now().toString(36).toUpperCase().slice(-4) : '' });
  };

  const openEdit = (batch: Batch) => {
    setEditing(batch);
    setDraft({
      batch_number: batch.batch_number,
      product_id: String(batch.product_id),
      warehouse_id: batch.warehouse_id ? String(batch.warehouse_id) : '',
      quantity: String(batch.quantity),
      mfg_date: batch.mfg_date ?? '',
      exp_date: batch.exp_date ?? '',
      cost_price: String(batch.cost_price),
      supplier_id: batch.supplier_id ? String(batch.supplier_id) : '',
      po_number: batch.po_number ?? '',
      location_bin: '',
    });
  };

  const openDetail = async (batch: Batch) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      const full = await api.batch(batch.id);
      setDetail(full);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not load batch', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.batch_number.trim() || !draft.product_id) {
      toast.push('Batch number and product are required', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        batch_number: draft.batch_number.trim().toUpperCase(),
        product_id: Number(draft.product_id),
        warehouse_id: draft.warehouse_id ? Number(draft.warehouse_id) : undefined,
        quantity: Math.max(0, Number(draft.quantity) || 0),
        mfg_date: draft.mfg_date || undefined,
        exp_date: draft.exp_date || undefined,
        cost_price: Number(draft.cost_price) || 0,
        supplier_id: draft.supplier_id ? Number(draft.supplier_id) : undefined,
        po_number: draft.po_number || undefined,
        location_bin: draft.location_bin || undefined,
      };
      if (editing) {
        await api.updateBatch(editing.id, payload as any);
        toast.push(`${draft.batch_number} updated`);
      } else {
        await api.createBatch(payload as any);
        toast.push(`${draft.batch_number} batch created`);
      }
      setDraft(null);
      setEditing(null);
      reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const submitConsume = async () => {
    if (!consumeTarget) return;
    const qty = Math.max(1, Math.trunc(Number(consumeQty) || 1));
    if (qty > consumeTarget.quantity) {
      toast.push(`Only ${consumeTarget.quantity} units available`, 'error');
      return;
    }
    setBusy(true);
    try {
      await api.consumeBatch(consumeTarget.id, { quantity: qty });
      toast.push(`Issued ${qty} units from ${consumeTarget.batch_number}`);
      setConsumeTarget(null);
      setConsumeQty('1');
      reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Consume failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.updateBatch(deleteTarget.id, { status: 'closed' });
      toast.push(`${deleteTarget.batch_number} closed`, 'info');
      setDeleteTarget(null);
      reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to close batch', 'error');
    } finally {
      setBusy(false);
    }
  };

  const ackAlert = async (id: number) => {
    try {
      await api.acknowledgeAlert(id);
      toast.push('Alert acknowledged', 'info');
      setAlertAck(null);
      reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to acknowledge', 'error');
    }
  };

  const batchItems = (batchResult?.data as any)?.items ?? [];
  const alertItems = (alertResult?.data as any)?.items ?? [];

  const grid = alertsOnly ? null : (
    <div className="card-grid">
      {batchItems.map((batch: Batch) => {
        const tone = batch.exp_date ? (batch.exp_date < new Date().toISOString().slice(0, 10) ? 'rose' : (new Date(batch.exp_date).getTime() - Date.now() < 30 * 86400000 ? 'amber' : 'emerald')) : 'cyan';
        const expText = batch.exp_date ? `Exp ${dateOnly(batch.exp_date)}` : 'No expiry';
        const daysLeft = batch.exp_date ? Math.round((new Date(batch.exp_date).getTime() - Date.now()) / 86400000) : null;
        return (
          <div className={`product-card tone-${tone}`} key={batch.id}>
            <div className="pc-top">
              <div className="pc-emoji" style={{ background: `rgba(6,182,212,.14)`, borderColor: 'rgba(6,182,212,.3)' }}>
                <Package size={18} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="pc-name">{batch.batch_number}</div>
                <div className="pc-sku">{batch.product_name || 'Unknown product'} · {batch.status}</div>
              </div>
              <Badge tone={batch.status === 'active' ? 'emerald' : 'cyan'}>{batch.status}</Badge>
            </div>
            <div className="pc-rows">
              <div className="pc-row"><span>Quantity</span><b>{batch.quantity} units</b></div>
              <div className="pc-row"><span>Cost</span><b>{money(batch.cost_price)}</b></div>
              {batch.product_gst_rate ? <div className="pc-row"><span>GST</span><b>{batch.product_gst_rate}%</b></div> : null}
              {batch.warehouse_name ? <div className="pc-row"><span>Warehouse</span><b>{batch.warehouse_name}</b></div> : null}
              {batch.exp_date ? (
                <div className="pc-row" style={{ color: daysLeft !== null && daysLeft < 0 ? 'var(--rose)' : undefined }}>
                  <span>{expText}</span>
                  <b>{daysLeft !== null ? (daysLeft < 0 ? 'expired' : int(daysLeft) + ' days') : ''}</b>
                </div>
              ) : null}
              {batch.supplier_name ? <div className="pc-row muted"><span>Supplier</span><b>{batch.supplier_name}</b></div> : null}
            </div>
            <div className="pc-foot">
              <button className="btn sm tone" onClick={() => { setConsumeTarget(batch); setConsumeQty(String(batch.quantity)); }}><Truck size={13} /> Issue</button>
              <button className="btn icon sm ghost" onClick={() => openDetail(batch)} title="History"><History size={13} /></button>
              <button className="btn icon sm ghost" onClick={() => openEdit(batch)} title="Edit"><Edit size={13} /></button>
              <button className="btn icon sm ghost" onClick={() => setDeleteTarget(batch)} title="Close"><Trash2 size={13} /></button>
            </div>
          </div>
        );
      })}
    </div>
  );

  const alertsGrid = alertsOnly ? (
    <div className="card-grid">
      {alertItems.map((alert: ExpiryAlert) => (
        <div className={`product-card tone-${SEVERITY_TONE[alert.severity] || 'cyan'}`} key={alert.id}>
          <div className="pc-top">
            <div className="pc-emoji" style={{ background: `rgba(245,158,11,.14)`, borderColor: 'rgba(245,158,11,.3)' }}>
              <AlertTriangle size={18} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="pc-name">{alert.product_name || 'Unknown product'}</div>
              <div className="pc-sku">{alert.batch_number || alert.sku || ''} · {alert.severity}</div>
            </div>
            <Badge tone={SEVERITY_TONE[alert.severity] || 'cyan'}>{alert.severity}</Badge>
          </div>
          <div className="pc-rows">
            <div className="pc-row"><span>Quantity at risk</span><b>{alert.quantity} units</b></div>
            <div className="pc-row"><span>Alert date</span><b>{dateOnly(alert.alert_date)}</b></div>
            <div className="pc-row" style={{ color: alert.days_remaining < 0 ? 'var(--rose)' : undefined }}>
              <span>{int(alert.days_remaining) + ' days ' + (alert.days_remaining < 0 ? '(expired)' : 'left')}</span>
              <b>{alert.days_remaining < 0 ? 'expired' : int(alert.days_remaining) + ' days left'}</b>
            </div>
          </div>
          <div className="pc-foot">
            {!alert.acknowledged ? (
              <button className="btn sm primary" onClick={() => { setAlertAck(alert.id); ackAlert(alert.id); }}>
                <Clock size={13} /> Acknowledge
              </button>
            ) : (
              <Badge tone="blue">Acknowledged</Badge>
            )}
          </div>
        </div>
      ))}
    </div>
  ) : null;

  return (
    <div className="page">
      <PageHeader
        title="Batch & Expiry Control"
        description="FEFO batch ledger with manufacturing dates, expiry alerts and per-warehouse quantities."
      />
      <div className="stats-grid">
        {alertsOnly ? (
          <>
            <div className="stat tone-amber">
              <div className="stat-head"><div className="stat-icon"><AlertTriangle size={16} /></div><span className="stat-label">Expiry alerts</span></div>
              <div className="stat-value">{int((alertsData.data?.items?.length ?? 0))}</div>
              <div className="stat-foot"><span className="stat-sub">{alertsData.data?.summary?.critical ? int(alertsData.data.summary.critical) + ' critical' : 'No critical'}</span></div>
            </div>
          </>
        ) : (
          <>
            <div className="stat tone-cyan">
              <div className="stat-head"><div className="stat-icon"><Package size={16} /></div><span className="stat-label">Active batches</span></div>
              <div className="stat-value">{int((batchResult?.data as any)?.total ?? 0)}<small>batches</small></div>
              <div className="stat-foot"><span className="stat-sub">{int(((batchResult?.data as any)?.items ?? []).reduce((s: number, b: Batch) => s + b.quantity, 0))} total units</span></div>
            </div>
            <div className="stat tone-amber">
              <div className="stat-head"><div className="stat-icon"><AlertTriangle size={16} /></div><span className="stat-label">Expiring soon</span></div>
              <div className="stat-value">{int((alertsData.data?.items?.filter((a: ExpiryAlert) => !a.acknowledged && a.severity !== 'info')?.length) || 0)}<small>alerts</small></div>
              <div className="stat-foot"><span className="stat-sub">{int((alertsData.data?.summary?.critical) || 0)} critical · {int((alertsData.data?.summary?.warnings) || 0)} warning</span></div>
            </div>
          </>
        )}
      </div>

      <Panel
        title={alertsOnly ? 'Expiry alerts' : 'Batch ledger'}
        sub={alertsOnly ? `${alertsData.data?.total ?? 0} unreconciled expiry alerts` : `${data?.total ?? 0} batches across all products`}
        tone={alertsOnly ? 'amber' : 'cyan'}
        actions={
          <div className="row">
            <button className="btn sm ghost" onClick={reload}><RefreshCw size={14} /></button>
            {!alertsOnly && (
              <>
                <button className="btn sm ghost" onClick={() => { setAlertsOnly(true); setQuery((q) => ({ ...q, page: 1 })); }}><AlertTriangle size={14} /> Alerts</button>
              </>
            )}
            {alertsOnly && (
              <button className="btn sm ghost" onClick={() => { setAlertsOnly(false); setQuery((q) => ({ ...q, page: 1 })); }}><Package size={14} /> Batches</button>
            )}
            {!alertsOnly && <button className="btn sm primary" onClick={() => openCreate()}><Plus size={15} /> New batch</button>}
          </div>
        }
      >
        <div className="toolbar" style={{ marginBottom: 16 }}>
          <div className="search">
            <Search size={15} />
            <input className="input" placeholder="Search batch number, product…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          </div>
          {!alertsOnly && (
            <select className="select" style={{ width: 170 }} value={query.product_id} onChange={(e) => setQuery((q) => ({ ...q, product_id: e.target.value, page: 1 }))}>
              <option value="">All products</option>
              <option value="">—</option>
            </select>
          )}
          <select className="select" style={{ width: 150 }} value={query.warehouse_id || ''} onChange={(e) => setQuery((q) => ({ ...q, warehouse_id: e.target.value, page: 1 }))}>
            <option value="">All warehouses</option>
          </select>
          {!alertsOnly && (
            <select className="select" style={{ width: 130 }} value={query.status || ''} onChange={(e) => setQuery((q) => ({ ...q, status: e.target.value, page: 1 }))}>
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="closed">Closed</option>
            </select>
          )}
          <div className="segmented">
            {[
              { key: 'exp:asc', label: 'Expiry ↑' },
              { key: 'exp:desc', label: 'Expiry ↓' },
              { key: 'batch:asc', label: 'Batch ↑' },
              { key: 'qty:desc', label: 'Qty ↓' },
            ].map((option) => (
              <button key={option.key} className={`seg${(query.sort ?? '') === option.key ? ' active' : ''}`} onClick={() => setQuery((q) => ({ ...q, sort: option.key, page: 1 }))}>
                {option.label}
              </button>
            ))}
          </div>
          {!alertsOnly && ((data?.pages ?? 1) > 1 ? (
            <div className="pagination">
              {pages.map((page) => (
                <button key={page} className={`page-num${page === data?.page ? ' active' : ''}`} onClick={() => setQuery((q) => ({ ...q, page }))}>{page}</button>
              ))}
            </div>
          ) : null)}
        </div>

        {error ? <ErrorNote message={error} onRetry={reload} /> : null}
        {loading && !data ? <SkeletonRows rows={4} height={110} /> : null}

        {!loading && items.length === 0 ? (
          <Empty
            icon={<Package size={20} />}
            title={alertsOnly ? 'No expiry alerts' : 'No batches yet'}
            sub={alertsOnly ? 'All expiry alerts have been acknowledged or none are due.' : 'Create your first batch to start tracking expiry dates and FIFO issuing.'}
            action={!alertsOnly ? <button className="btn primary sm" onClick={() => openCreate()}><Plus size={14} /> New batch</button> : null}
          />
        ) : null}

        {grid}
        {alertsGrid}
      </Panel>

      <Modal open={!!draft} onClose={() => { setDraft(null); setEditing(null); }} title={editing ? `Edit ${editing.batch_number}` : 'New batch'} sub={editing ? `Batch ${editing.batch_number} · ${editing.product_name || ''}` : 'register a new batch with expiry tracking'} size="lg" footer={
        <>
          <button className="btn ghost" onClick={() => { setDraft(null); setEditing(null); }}>Cancel</button>
          <button className="btn primary" style={{ marginLeft: 'auto' }} onClick={save} disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create batch'}</button>
        </>
      }>
        {draft ? (
          <div className="form-grid">
            <Field label="Batch number" span>
              <input className="input" value={draft.batch_number} placeholder="MFG-2026-001" onChange={(e) => setDraft({ ...draft, batch_number: e.target.value.toUpperCase() })} />
            </Field>
            <Field label="Product" span>
              <select className="select" value={draft.product_id} onChange={(e) => { setDraft({ ...draft, product_id: e.target.value }); const p = e.target.selectedOptions[0]; if (p && !draft.batch_number) setDraft({ ...draft, batch_number: (p.dataset.sku || '') + '-' + Date.now().toString(36).toUpperCase().slice(-4) }); }}>
                <option value="">Select product…</option>
              </select>
            </Field>
            <Field label="Warehouse">
              <select className="select" value={draft.warehouse_id} onChange={(e) => setDraft({ ...draft, warehouse_id: e.target.value })}>
                <option value="">No warehouse</option>
              </select>
            </Field>
            <Field label="Quantity">
              <input className="input" type="number" min="0" value={draft.quantity} onChange={(e) => setDraft({ ...draft, quantity: e.target.value })} />
            </Field>
            <Field label="Mfg date">
              <input className="input" type="date" value={draft.mfg_date} onChange={(e) => setDraft({ ...draft, mfg_date: e.target.value })} />
            </Field>
            <Field label="Exp date">
              <input className="input" type="date" value={draft.exp_date} onChange={(e) => setDraft({ ...draft, exp_date: e.target.value })} />
            </Field>
            <Field label="Unit cost (₹)">
              <input className="input" type="number" min="0" step="0.01" value={draft.cost_price} onChange={(e) => setDraft({ ...draft, cost_price: e.target.value })} />
            </Field>
            <Field label="Supplier">
              <select className="select" value={draft.supplier_id} onChange={(e) => setDraft({ ...draft, supplier_id: e.target.value })}>
                <option value="">No supplier</option>
              </select>
            </Field>
            <Field label="PO number">
              <input className="input" value={draft.po_number} placeholder="PO-2101" onChange={(e) => setDraft({ ...draft, po_number: e.target.value })} />
            </Field>
            <Field label="Bin / location">
              <input className="input" value={draft.location_bin} placeholder="A-04" onChange={(e) => setDraft({ ...draft, location_bin: e.target.value })} />
            </Field>
          </div>
        ) : null}
      </Modal>

      <Modal open={!!consumeTarget} onClose={() => setConsumeTarget(null)} title="Issue stock (FIFO)" sub={consumeTarget ? `${consumeTarget.batch_number} · ${consumeTarget.product_name || ''} · ${consumeTarget.quantity} in stock` : ''} size="sm" footer={
        <>
          <button className="btn ghost" onClick={() => setConsumeTarget(null)}>Cancel</button>
          <button className="btn primary" style={{ marginLeft: 'auto' }} onClick={submitConsume} disabled={busy}>{busy ? 'Issuing…' : 'Issue stock'}</button>
        </>
      }>
        <Field label="Quantity to issue">
          <input className="input" type="number" min="1" value={consumeQty} max={consumeTarget?.quantity ?? 9999} onChange={(e) => setConsumeQty(e.target.value)} />
        </Field>
        <p className="muted" style={{ fontSize: 12 }}>Stock will be deducted from this batch and the product's total stock.</p>
      </Modal>

      <Modal open={!!detail || detailLoading} onClose={() => { setDetail(null); setDetailLoading(false); }} title={detail ? detail.batch_number : 'Loading…'} sub={detail ? `${detail.product_name || ''} · ${detail.status}` : ''} size="md">
        {detailLoading ? <SkeletonRows rows={3} height={48} /> : null}
        {detail && (
          <div className="spread" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <div className="chip">Qty <b>{detail.quantity}</b></div>
            <div className="chip">Cost <b>{money(detail.cost_price)}</b></div>
            {detail.product_gst_rate ? <div className="chip">GST <b>{detail.product_gst_rate}%</b></div> : null}
            {detail.warehouse_name ? <div className="chip">Warehouse <b>{detail.warehouse_name} ({detail.warehouse_code})</b></div> : null}
            {detail.exp_date ? <div className="chip">Expiry <b>{dateOnly(detail.exp_date)}</b></div> : null}
            {detail.mfg_date ? <div className="chip">Mfg <b>{dateOnly(detail.mfg_date)}</b></div> : null}
            {detail.supplier_name ? <div className="chip">Supplier <b>{detail.supplier_name}</b></div> : null}
            {detail.po_number ? <div className="chip">PO <b>{detail.po_number}</b></div> : null}
          </div>
        )}
      </Modal>

      <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Close batch" sub="this marks the batch as closed and prevents further issues" size="sm" footer={
        <>
          <button className="btn ghost" onClick={() => setDeleteTarget(null)}>Cancel</button>
          <button className="btn danger" style={{ marginLeft: 'auto' }} onClick={confirmDelete} disabled={busy}>{busy ? 'Closing…' : 'Close batch'}</button>
        </>
      }>
        <p className="muted" style={{ fontSize: 13 }}>Close <b style={{ color: 'var(--text)' }}>{deleteTarget?.batch_number}</b> ({deleteTarget?.product_name})? This batch will no longer accept stock issues.</p>
      </Modal>
    </div>
  );
}
