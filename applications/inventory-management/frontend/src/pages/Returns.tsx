import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight, Check, Clock, Copy, History, Plus, RefreshCw, RotateCcw,
  Search, Trash2, X, FileText, CreditCard, AlertCircle, Eye,
} from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { useToast } from '../components/Toast';
import { Badge, Empty, ErrorNote, Field, Modal, Panel, SkeletonRows } from '../components/ui';
import PageHeader from '../components/layout/PageHeader';
import { dateOnly, int, money, relTime } from '../lib/format';
import type { Return, ReturnItem, DebitNote, SaleItem } from '../types';

type Line = {
  product_id: string;
  quantity: string;
  unit_price: string;
  tds_amount: string;
  notes: string;
};

const emptyLine: Line = { product_id: '', quantity: '1', unit_price: '', tds_amount: '', notes: '' };

export default function Returns() {
  const toast = useToast();
  const [view, setView] = useState<'returns' | 'debitnotes'>('returns');
  const [query, setQuery] = useState({ q: '', status: '', customer_id: '', sale_id: '', page: 1, limit: 20, sort: 'created_at:desc' });
  const [searchInput, setSearchInput] = useState('');

  const [returnDraft, setReturnDraft] = useState<{
    sale_id: string;
    customer_id: string;
    customer_name: string;
    items: Line[];
    reason: string;
    return_date: string;
    notes: string;
  } | null>(null);
  const [returnSaving, setReturnSaving] = useState(false);

  const [returnTarget, setReturnTarget] = useState<Return | null>(null);
  const [returnLoading, setReturnLoading] = useState(false);
  const [returnActionsLoading, setReturnActionsLoading] = useState(false);
  const [returnItemMap, setReturnItemMap] = useState<Record<number, { quantity: number; restocked: boolean }>>({});

  const [debitNoteTarget, setDebitNoteTarget] = useState<DebitNote | null>(null);
  const [debitActionLoading, setDebitActionLoading] = useState(false);
  const [debitAdjustDraft, setDebitAdjustDraft] = useState<{ amount: string; notes: string } | null>(null);

  const { data, loading, error, reload } = useApi(() => api.returns({ q: query.q || undefined, status: query.status || undefined, customer_id: query.customer_id ? Number(query.customer_id) : undefined, sale_id: query.sale_id ? Number(query.sale_id) : undefined, page: query.page, limit: query.limit, sort: query.sort }), [query.q, query.status, query.customer_id, query.sale_id, query.page, query.limit, query.sort]);

  const debitData = useApi(() => api.debitNotes({ q: '', status: '', page: 1, limit: 20 }), []);

  useEffect(() => {
    const id = window.setTimeout(() => setQuery((q) => ({ ...q, q: searchInput, page: 1 })), 280);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  const items = data?.items ?? [];

  const statusColor = (s: string): 'cyan' | 'violet' | 'magenta' | 'emerald' | 'amber' | 'blue' | 'rose' | undefined => {
    if (s === 'processed') return 'emerald';
    if (s === 'approved') return 'cyan';
    if (s === 'requested') return 'amber';
    if (s === 'cancelled') return 'rose';
    return undefined;
  };

  const openReturn = (sale?: any) => {
    setReturnDraft({
      sale_id: sale ? String(sale.id) : '',
      customer_id: sale ? String(sale.customer_id) : '',
      customer_name: sale ? sale.customer_name : '',
      items: [],
      reason: '',
      return_date: new Date().toISOString().slice(0, 10),
      notes: '',
    });
  };

  const addLine = () => {
    if (!returnDraft) return;
    returnDraft.items = [...returnDraft.items, { ...emptyLine }];
    setReturnDraft({ ...returnDraft });
  };

  const removeLine = (idx: number) => {
    if (!returnDraft) return;
    returnDraft.items = returnDraft.items.filter((_, i) => i !== idx);
    setReturnDraft({ ...returnDraft });
  };

  const updateLine = (idx: number, field: keyof Line, value: string) => {
    if (!returnDraft) return;
    returnDraft.items = returnDraft.items.map((l, i) => i === idx ? { ...l, [field]: value } : l);
    setReturnDraft({ ...returnDraft });
  };

  const submitReturn = async () => {
    if (!returnDraft) return;
    if (!returnDraft.sale_id) {
      toast.push('Select a sale', 'error');
      return;
    }
    if (!returnDraft.items.length) {
      toast.push('Add at least one return line', 'error');
      return;
    }
    setReturnSaving(true);
    try {
      await api.createReturn({
        sale_id: Number(returnDraft.sale_id),
        customer_id: returnDraft.customer_id ? Number(returnDraft.customer_id) : undefined,
        customer_name: returnDraft.customer_name || undefined,
        items: returnDraft.items.map((l) => ({
          product_id: Number(l.product_id),
          quantity: Math.max(1, Math.trunc(Number(l.quantity) || 1)),
          unit_price: l.unit_price ? Number(l.unit_price) : undefined,
          tds_amount: l.tds_amount ? Number(l.tds_amount) : undefined,
          notes: l.notes || undefined,
        })),
        reason: returnDraft.reason || undefined,
        return_date: returnDraft.return_date || undefined,
        notes: returnDraft.notes || undefined,
      });
      toast.push('Return request created', 'info');
      setReturnDraft(null);
      setQuery((q) => ({ ...q, page: 1 }));
      setReturnSaving(false);
      reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Return failed', 'error');
    } finally {
      setReturnSaving(false);
    }
  };

  const approveReturn = async (id: number) => {
    setReturnActionsLoading(true);
    try {
      await api.approveReturn(id);
      toast.push('Return approved — stock restocked', 'info');
      setReturnLoading(true);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Approval failed', 'error');
    } finally {
      setReturnActionsLoading(false);
    }
  };

  const processReturn = async (id: number) => {
    setReturnActionsLoading(true);
    try {
      await api.processReturn(id);
      toast.push('Return processed — debit note issued', 'info');
      setReturnLoading(true);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Processing failed', 'error');
    } finally {
      setReturnActionsLoading(false);
    }
  };

  const cancelReturn = async (id: number) => {
    setReturnActionsLoading(true);
    try {
      await api.cancelReturn(id);
      toast.push('Return cancelled', 'info');
      setReturnLoading(true);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Cancel failed', 'error');
    } finally {
      setReturnActionsLoading(false);
    }
  };

  const openDebitNote = async (dn: DebitNote) => {
    setDebitNoteTarget(dn);
    if (dn.status === 'issued') {
      setDebitAdjustDraft({ amount: String(dn.amount), notes: dn.notes || '' });
    } else {
      setDebitAdjustDraft(null);
    }
  };

  const submitAdjust = async () => {
    if (!debitAdjustDraft || !debitNoteTarget) return;
    const amount = Number(debitAdjustDraft.amount);
    if (!amount || amount <= 0) {
      toast.push('Enter a valid amount', 'error');
      return;
    }
    setDebitActionLoading(true);
    try {
      await api.adjustDebitNote(debitNoteTarget.id, { amount, notes: debitAdjustDraft.notes || undefined });
      toast.push(`Debit note ${debitNoteTarget.dn_number} adjusted to ${money(amount)}`);
      setDebitNoteTarget(null);
      setDebitAdjustDraft(null);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Adjustment failed', 'error');
    } finally {
      setDebitActionLoading(false);
    }
  };

  const voidDebitNote = async () => {
    if (!debitNoteTarget) return;
    setDebitActionLoading(true);
    try {
      await api.voidDebitNote(debitNoteTarget.id);
      toast.push(`Debit note ${debitNoteTarget.dn_number} voided`, 'info');
      setDebitNoteTarget(null);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Void failed', 'error');
    } finally {
      setDebitActionLoading(false);
    }
  };

  const summary = data?.summary;
  const grid = view === 'returns' ? (
    <div className="card-grid">
      {items.map((ret: Return) => (
        <div className={`product-card tone-${statusColor(ret.status)}`} key={ret.id}>
          <div className="pc-top">
            <div className="pc-emoji" style={{ background: `rgba(245,158,11,.14)`, borderColor: 'rgba(245,158,11,.3)' }}>
              <History size={18} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="pc-name">{ret.return_number}</div>
              <div className="pc-sku">{ret.order_number || ''} · {ret.customer_name}</div>
            </div>
            <Badge tone={statusColor(ret.status)}>{ret.status}</Badge>
          </div>
          <div className="pc-rows">
            <div className="pc-row muted"><span>Reason</span><b>{ret.reason || '—'}</b></div>
            <div className="pc-row"><span>Date</span><b>{ret.return_date ? dateOnly(ret.return_date) : '—'}</b></div>
            {ret.total_amount !== undefined && <div className="pc-row"><span>Return value</span><b>{money(ret.total_amount)}</b></div>}
            {ret.items && ret.items.length > 0 && <div className="pc-row muted"><span>Items</span><b>{ret.items.length}</b></div>}
            {ret.processed_at && <div className="pc-row muted"><span>Processed</span><b>{dateOnly(ret.processed_at)}</b></div>}
            {ret.created_at && <div className="pc-row muted"><span>Requested</span><b>{relTime(ret.created_at)}</b></div>}
          </div>
          <div className="pc-foot">
            {ret.status === 'requested' && (
              <button className="btn sm primary" onClick={() => approveReturn(ret.id)}><Check size={13} /> Approve</button>
            )}
            {ret.status === 'approved' && (
              <button className="btn sm primary" onClick={() => processReturn(ret.id)}><RotateCcw size={13} /> Process</button>
            )}
            {(ret.status === 'requested' || ret.status === 'approved') && (
              <button className="btn icon sm ghost" onClick={() => cancelReturn(ret.id)} title="Cancel"><X size={13} /></button>
            )}
            {ret.status === 'processed' && <Badge tone="emerald" solid>Done</Badge>}
          </div>
        </div>
      ))}
    </div>
  ) : null;

  return (
    <div className="page">
      <PageHeader
        title="Returns & Credit Notes"
        description="Customer returns, restocking status and issued debit notes with full transaction traceability."
      />
      <div className="stats-grid">
        {view === 'returns' ? (
          <>
            <div className="stat tone-amber">
              <div className="stat-head"><div className="stat-icon"><History size={16} /></div><span className="stat-label">Returns</span></div>
              <div className="stat-value">{int(summary?.total ?? 0)}<small>total</small></div>
              <div className="stat-foot"><span className="stat-sub">{int(summary?.requested ?? 0)} requested · {int(summary?.approved ?? 0)} approved · {int(summary?.processed ?? 0)} processed</span></div>
            </div>
            {summary && summary.total > 0 && (
              <div className="stat tone-emerald">
                <div className="stat-head"><div className="stat-icon"><CreditCard size={16} /></div><span className="stat-label">Processed value</span></div>
                <div className="stat-value">{money(items.filter((r: Return) => r.status === 'processed').reduce((s: number, r: Return) => s + (r.total_amount || 0), 0), true)}</div>
                <div className="stat-foot"><span className="stat-sub">restocked value</span></div>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="stat tone-cyan">
              <div className="stat-head"><div className="stat-icon"><FileText size={16} /></div><span className="stat-label">Debit notes</span></div>
              <div className="stat-value">{int(debitData.data?.total ?? 0)}<small>notes</small></div>
              <div className="stat-foot"><span className="stat-sub">{money(debitData.data?.summary?.issued_total ?? 0)} issued · {money(debitData.data?.summary?.adjusted_total ?? 0)} adjusted</span></div>
            </div>
          </>
        )}
      </div>

      <Panel
        title="Returns & debit notes"
        sub={view === 'returns' ? `${data?.total ?? 0} returns` : `${debitData.data?.total ?? 0} debit notes`}
        tone={view === 'returns' ? 'amber' : 'cyan'}
        actions={
          <div className="row">
            <button className="btn sm ghost" onClick={() => setView('returns')}><History size={14} /> Returns</button>
            <button className="btn sm ghost" onClick={() => setView('debitnotes')}><FileText size={14} /> Debit notes</button>
            <button className="btn sm ghost" onClick={reload}><RefreshCw size={14} /></button>
            {view === 'returns' && <button className="btn sm primary" onClick={() => setReturnDraft({ sale_id: '', customer_id: '', customer_name: '', items: [emptyLine], reason: '', return_date: new Date().toISOString().slice(0, 10), notes: '' })}><Plus size={15} /> New return</button>}
          </div>
        }
      >
        {view === 'returns' ? (
          <>
            <div className="toolbar" style={{ marginBottom: 16 }}>
              <div className="search">
                <Search size={15} />
                <input className="input" placeholder="Search return number, order, customer…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
              </div>
              <select className="select" style={{ width: 130 }} value={query.status} onChange={(e) => setQuery((q) => ({ ...q, status: e.target.value, page: 1 }))}>
                <option value="">All statuses</option>
                <option value="requested">Requested</option>
                <option value="approved">Approved</option>
                <option value="processed">Processed</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <div className="segmented" style={{ marginLeft: 'auto' }}>
                <button className={`seg${query.sort === 'created_at:desc' ? ' active' : ''}`} onClick={() => setQuery((q) => ({ ...q, sort: 'created_at:desc', page: 1 }))}>Recent</button>
                <button className={`seg${query.sort === 'return_number:asc' ? ' active' : ''}`} onClick={() => setQuery((q) => ({ ...q, sort: 'return_number:asc', page: 1 }))}>By number</button>
              </div>
            </div>

            {error ? <ErrorNote message={error} onRetry={reload} /> : null}
            {loading && !data ? <SkeletonRows rows={4} height={110} /> : null}

            {!loading && items.length === 0 ? (
              <Empty
                icon={<History size={20} />}
                title="No returns yet"
                sub="Create a return when a customer sends back purchased items."
                action={<button className="btn primary sm" onClick={() => openReturn()}><Plus size={14} /> New return</button>}
              />
            ) : null}

            {grid}
            {(data?.pages ?? 1) > 1 ? (
              <div className="pagination">
                {useMemo(() => {
                  const t = data?.pages ?? 1;
                  const c = data?.page ?? 1;
                  const list: number[] = [];
                  for (let i = Math.max(1, c - 2); i <= Math.min(t, c + 2); i++) list.push(i);
                  return list;
                }, [data?.pages, data?.page]).map((page) => (
                  <button key={page} className={`page-num${page === data?.page ? ' active' : ''}`} onClick={() => setQuery((q) => ({ ...q, page }))}>{page}</button>
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div className="toolbar" style={{ marginBottom: 16 }}>
              <div className="search">
                <Search size={15} />
                <input className="input" placeholder="Search note number…" />
              </div>
              <select className="select" style={{ width: 130 }} value="" onChange={(e) => {}}>
                <option value="">All statuses</option>
              </select>
              <button className="btn sm ghost" onClick={() => setView('returns')}><History size={14} /> Back</button>
            </div>
            {debitData.data && debitData.data.items.length === 0 ? (
              <Empty icon={<FileText size={20} />} title="No debit notes" sub="Debit notes are created when returns are processed." />
            ) : null}
            {debitData.data && (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Note</th>
                      <th>Date</th>
                      <th>Customer</th>
                      <th className="num">Amount</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {debitData.data.items.map((dn: DebitNote) => (
                      <tr key={dn.id}>
                        <td>
                          <div className="cell-main">
                            <div className="avatar-emoji tone-cyan"><FileText size={14} /></div>
                            <div style={{ minWidth: 0 }}>
                              <div className="cell-title">{dn.dn_number}</div>
                              <div className="cell-sub">{dn.return_number || ''}</div>
                            </div>
                          </div>
                        </td>
                        <td className="muted">{dateOnly(dn.issue_date)}</td>
                        <td className="muted">{dn.customer_name || '—'}</td>
                        <td className="num strong">{money(dn.amount)}</td>
                        <td>
                          <Badge tone={dn.status === 'adjusted' ? 'amber' : dn.status === 'voided' ? 'rose' : 'emerald'}>{dn.status}</Badge>
                        </td>
                        <td>
                          <div className="row" style={{ justifyContent: 'flex-end' }}>
                            {dn.status === 'issued' && (
                              <>
                                <button className="btn icon sm primary" onClick={() => openDebitNote(dn)} title="Adjust"><CreditCard size={13} /></button>
                                <button className="btn icon sm ghost" onClick={() => voidDebitNote()} title="Void"><X size={13} /></button>
                              </>
                            )}
                            <button className="btn icon sm ghost" onClick={() => openDebitNote(dn)} title="View"><Eye size={13} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div style={{ marginTop: 10 }}>
                  <div className="row" style={{ gap: 16 }}>
                    <div className="chip">Issued <b>{money(debitData.data.summary.issued_total)}</b></div>
                    <div className="chip">Adjusted <b>{money(debitData.data.summary.adjusted_total)}</b></div>
                    <div className="chip">Voided <b>{money(debitData.data.summary.voided_total)}</b></div>
                    <div className="chip">Total <b>{money(debitData.data.summary.issued_total + debitData.data.summary.adjusted_total + debitData.data.summary.voided_total)}</b></div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </Panel>

      <Modal open={!!returnDraft} onClose={() => setReturnDraft(null)} title={returnDraft?.sale_id ? 'New return request' : 'New return request'} sub="record items being returned by a customer" size="lg" footer={
        <>
          <button className="btn ghost" onClick={() => setReturnDraft(null)}>Cancel</button>
          <button className="btn primary" style={{ marginLeft: 'auto' }} onClick={submitReturn} disabled={returnSaving}>{returnSaving ? 'Creating…' : 'Create return request'}</button>
        </>
      }>
        {returnDraft && (
          <div className="form-grid">
            <Field label="Sale / order" span>
              <select className="select" value={returnDraft.sale_id} onChange={(e) => {
                const val = e.target.value;
                // Try to fetch sale info
                if (val) {
                  api.sale(Number(val)).then((s: any) => {
                    setReturnDraft((d) => d ? {
                      ...d,
                      customer_id: String(s.customer_id || ''),
                      customer_name: s.customer_name || '',
                    } : d);
                  }).catch(() => {});
                }
                setReturnDraft({ ...returnDraft, sale_id: val });
              }}>
                <option value="">Select sale…</option>
              </select>
            </Field>
            {returnDraft.sale_id && <Field label="Customer"><input className="input" value={returnDraft.customer_name} readOnly style={{ opacity: 0.7 }} /></Field>}
            <Field label="Customer (override)">
              <input className="input" value={returnDraft.customer_name} onChange={(e) => setReturnDraft({ ...returnDraft, customer_name: e.target.value })} />
            </Field>
            <Field label="Reason">
              <select className="select" value={returnDraft.reason} onChange={(e) => setReturnDraft({ ...returnDraft, reason: e.target.value })}>
                <option value="">Select reason…</option>
                <option value="Defective product">Defective product</option>
                <option value="Wrong item sent">Wrong item sent</option>
                <option value="Customer changed mind">Customer changed mind</option>
                <option value="Quality issue">Quality issue</option>
                <option value="Late delivery">Late delivery</option>
                <option value="Other">Other</option>
              </select>
            </Field>
            <Field label="Return date">
              <input className="input" type="date" value={returnDraft.return_date} onChange={(e) => setReturnDraft({ ...returnDraft, return_date: e.target.value })} />
            </Field>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <button className="btn sm" onClick={addLine}><Plus size={13} /> Add line</button>
              <span className="muted" style={{ fontSize: 12 }}>Add the items being returned. Unit price defaults to product sell price.</span>
            </div>
            {returnDraft.items.map((line, idx) => (
              <div key={idx} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', marginBottom: 8, background: 'rgba(255,255,255,.03)' }}>
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                  <span className="muted" style={{ fontSize: 11 }}>Line {idx + 1}</span>
                  <button className="btn icon sm ghost" onClick={() => removeLine(idx)}><X size={12} /></button>
                </div>
                <div className="row">
                  <div style={{ flex: 1 }}>
                    <Field label="Product">
                      <select className="select" value={line.product_id} onChange={(e) => updateLine(idx, 'product_id', e.target.value)}>
                        <option value="">Select product…</option>
                      </select>
                    </Field>
                  </div>
                  <div style={{ flex: 0.5 }}>
                    <Field label="Qty">
                      <input className="input" type="number" min="1" value={line.quantity} onChange={(e) => updateLine(idx, 'quantity', e.target.value)} />
                    </Field>
                  </div>
                  <div style={{ flex: 0.6 }}>
                    <Field label="Unit price (₹)">
                      <input className="input" type="number" min="0" step="0.01" value={line.unit_price} onChange={(e) => updateLine(idx, 'unit_price', e.target.value)} />
                    </Field>
                  </div>
                  <div style={{ flex: 0.5 }}>
                    <Field label="TDS (₹)">
                      <input className="input" type="number" min="0" step="0.01" value={line.tds_amount} onChange={(e) => updateLine(idx, 'tds_amount', e.target.value)} />
                    </Field>
                  </div>
                </div>
                <Field label="Notes">
                  <input className="input" value={line.notes} placeholder="Condition, remarks…" onChange={(e) => updateLine(idx, 'notes', e.target.value)} />
                </Field>
              </div>
            ))}
            <Field label="Notes" span>
              <textarea className="textarea" rows={2} value={returnDraft.notes} onChange={(e) => setReturnDraft({ ...returnDraft, notes: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>

      <Modal open={!!debitNoteTarget} onClose={() => { setDebitNoteTarget(null); setDebitAdjustDraft(null); }} title={debitNoteTarget ? `Debit note ${debitNoteTarget.dn_number}` : ''} sub={debitNoteTarget ? `${debitNoteTarget.customer_name || ''} · ${money(debitNoteTarget.amount)} · ${debitNoteTarget.status}` : ''} size="md" footer={<button className="btn ghost" onClick={() => { setDebitNoteTarget(null); setDebitAdjustDraft(null); }}>Close</button>}>
        {debitNoteTarget && (
          <>
            <div className="spread" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
              <div className="chip">Customer <b>{debitNoteTarget.customer_name || '—'}</b></div>
              <div className="chip">Issue date <b>{dateOnly(debitNoteTarget.issue_date)}</b></div>
              <div className="chip">Status <b>{debitNoteTarget.status}</b></div>
              <div className="chip tone-emerald">Amount <b>{money(debitNoteTarget.amount)}</b></div>
              {debitNoteTarget.return_number && <div className="chip">Return <b>{debitNoteTarget.return_number}</b></div>}
            </div>
            {debitNoteTarget.status === 'issued' && debitAdjustDraft && (
              <div className="form-grid">
                <Field label="Adjusted amount (₹)" span>
                  <input className="input" type="number" min="0.01" step="0.01" value={debitAdjustDraft.amount} onChange={(e) => setDebitAdjustDraft({ ...debitAdjustDraft, amount: e.target.value })} />
                </Field>
                <Field label="Notes" span>
                  <textarea className="textarea" rows={2} value={debitAdjustDraft.notes} onChange={(e) => setDebitAdjustDraft({ ...debitAdjustDraft, notes: e.target.value })} />
                </Field>
              </div>
            )}
            {debitNoteTarget.notes && <p className="muted" style={{ fontSize: 12 }}>Notes: {debitNoteTarget.notes}</p>}
            {debitNoteTarget.status === 'issued' && (
              <div className="row" style={{ marginTop: 12, gap: 8 }}>
                <button className="btn ghost" onClick={() => voidDebitNote()} disabled={debitActionLoading}>Void note</button>
                <button className="btn primary" onClick={submitAdjust} disabled={debitActionLoading}>{debitActionLoading ? 'Adjusting…' : 'Adjust amount'}</button>
              </div>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
