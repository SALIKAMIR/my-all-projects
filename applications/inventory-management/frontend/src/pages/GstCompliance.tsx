import { useEffect, useState } from 'react';
import {
  FileText, Download, Eye, Plus, RefreshCw, Search, Calendar,
  Truck, X, Receipt,
} from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { useToast } from '../components/Toast';
import { Badge, Empty, ErrorNote, Field, Modal, Panel, SkeletonRows } from '../components/ui';
import PageHeader from '../components/layout/PageHeader';
import { dateOnly, int, money, monthLabel, round2 } from '../lib/format';
import type { GstSummary, Gstr1Response, TcsLiabilityResponse, EwayBill, GstPeriod } from '../types';

type EwayDraft = {
  document_number: string;
  document_type: string;
  supplier_id: string;
  customer_id: string;
  supplier_name: string;
  customer_name: string;
  supplier_gstin: string;
  customer_gstin: string;
  from_place: string;
  to_place: string;
  vehicle_number: string;
  transport_type: string;
  distance: string;
  reason: string;
  total_value: string;
  notes: string;
};

const emptyEway: EwayDraft = {
  document_number: '', document_type: 'invoice', supplier_id: '', customer_id: '',
  supplier_name: '', customer_name: '', supplier_gstin: '', customer_gstin: '',
  from_place: '', to_place: '', vehicle_number: '', transport_type: 'road',
  distance: '', reason: '', total_value: '', notes: '',
};

export default function GstCompliance() {
  const toast = useToast();
  const [tab, setTab] = useState<'summary' | 'gstr1' | 'tcs' | 'eway'>('summary');
  const [period, setPeriod] = useState<string | null>(null);

  const [summary, setSummary] = useState<GstSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  const [gstr1, setGstr1] = useState<Gstr1Response | null>(null);
  const [gstr1Loading, setGstr1Loading] = useState(true);

  const [tcs, setTcs] = useState<TcsLiabilityResponse | null>(null);
  const [tcsLoading, setTcsLoading] = useState(true);

  const [ewayData, setEwayData] = useState<{ items: EwayBill[]; total: number; page: number; pages: number; limit: number } | null>(null);
  const [ewayLoading, setEwayLoading] = useState(true);
  const [ewayPage, setEwayPage] = useState(1);
  const [ewayStatusFilter, setEwayStatusFilter] = useState('');

  const [ewayDraft, setEwayDraft] = useState<EwayDraft | null>(null);
  const [ewaySaving, setEwaySaving] = useState(false);
  const [ewayTarget, setEwayTarget] = useState<EwayBill | null>(null);
  const [ewayExtendDraft, setEwayExtendDraft] = useState<{ notes: string } | null>(null);
  const [ewayActionLoading, setEwayActionLoading] = useState(false);

  const periodsData = useApi(() => api.gstPeriods(), []);

  const loadSummary = async () => {
    setSummaryLoading(true);
    try {
      const data = await api.gstSummary(period || undefined);
      setSummary(data);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to load summary', 'error');
    } finally {
      setSummaryLoading(false);
    }
  };

  const loadGstr1 = async () => {
    setGstr1Loading(true);
    try {
      const data = await api.gstr1(period || undefined);
      setGstr1(data);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to load GSTR-1', 'error');
    } finally {
      setGstr1Loading(false);
    }
  };

  const loadTcs = async () => {
    setTcsLoading(true);
    try {
      const data = await api.tcsLiability(period || undefined);
      setTcs(data);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to load TCS liability', 'error');
    } finally {
      setTcsLoading(false);
    }
  };

  const loadEway = async () => {
    setEwayLoading(true);
    try {
      const data = await api.ewayBills({ status: ewayStatusFilter || undefined, page: ewayPage, limit: 20 });
      setEwayData(data);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to load e-way bills', 'error');
    } finally {
      setEwayLoading(false);
    }
  };

  const reload = () => {
    if (tab === 'summary') loadSummary();
    else if (tab === 'gstr1') loadGstr1();
    else if (tab === 'tcs') loadTcs();
    else if (tab === 'eway') loadEway();
  };

  useEffect(() => {
    if (tab === 'summary') loadSummary();
    if (tab === 'gstr1') loadGstr1();
    if (tab === 'tcs') loadTcs();
    if (tab === 'eway') loadEway();
  }, [tab, period, ewayPage, ewayStatusFilter]);

  useEffect(() => {
    if (periodsData.data?.periods?.length) {
      const latest = periodsData.data.periods[0].period_key;
      if (!period) setPeriod(latest);
    }
  }, [periodsData.data]);

  const statusColor = (s: string): 'cyan' | 'violet' | 'magenta' | 'emerald' | 'amber' | 'blue' | 'rose' | undefined => {
    if (s === 'completed') return 'emerald';
    if (s === 'cancelled') return 'rose';
    if (s === 'expired' || s === 'voided' || s === 'adjusted') return 'amber';
    if (s === 'active' || s === 'issued') return 'cyan';
    return undefined;
  };

  const openEway = () => {
    setEwayTarget(null);
    setEwayDraft({ ...emptyEway });
  };

  const openEwayEdit = (bill: EwayBill) => {
    setEwayTarget(bill);
    setEwayDraft({
      document_number: bill.document_number,
      document_type: bill.document_type,
      supplier_id: bill.supplier_id ? String(bill.supplier_id) : '',
      customer_id: bill.customer_id ? String(bill.customer_id) : '',
      supplier_name: bill.supplier_name || '',
      customer_name: bill.customer_name || '',
      supplier_gstin: bill.supplier_gstin || '',
      customer_gstin: bill.customer_gstin || '',
      from_place: bill.from_place || '',
      to_place: bill.to_place || '',
      vehicle_number: bill.vehicle_number || '',
      transport_type: bill.transport_type,
      distance: bill.distance || '',
      reason: bill.reason || '',
      total_value: String(bill.total_value),
      notes: bill.notes || '',
    });
    setEwayExtendDraft({ notes: bill.notes || '' });
  };

  const submitEway = async () => {
    if (!ewayDraft) return;
    if (!ewayDraft.document_number.trim()) {
      toast.push('Document number is required', 'error');
      return;
    }
    if (!ewayDraft.total_value || Number(ewayDraft.total_value) <= 0) {
      toast.push('Enter a valid total value', 'error');
      return;
    }
    setEwaySaving(true);
    try {
      await api.createEwayBill({
        document_number: ewayDraft.document_number.trim(),
        document_type: ewayDraft.document_type,
        supplier_id: ewayDraft.supplier_id ? Number(ewayDraft.supplier_id) : undefined,
        customer_id: ewayDraft.customer_id ? Number(ewayDraft.customer_id) : undefined,
        supplier_name: ewayDraft.supplier_name || undefined,
        customer_name: ewayDraft.customer_name || undefined,
        supplier_gstin: ewayDraft.supplier_gstin || undefined,
        customer_gstin: ewayDraft.customer_gstin || undefined,
        from_place: ewayDraft.from_place || undefined,
        to_place: ewayDraft.to_place || undefined,
        vehicle_number: ewayDraft.vehicle_number || undefined,
        transport_type: ewayDraft.transport_type,
        distance: ewayDraft.distance || undefined,
        reason: ewayDraft.reason || undefined,
        total_value: Number(ewayDraft.total_value),
        notes: ewayDraft.notes || undefined,
      });
      toast.push('E-way bill created', 'info');
      setEwayDraft(null);
      setEwayPage(1);
      setEwaySaving(false);
      loadEway();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'E-way bill creation failed', 'error');
    } finally {
      setEwaySaving(false);
    }
  };

  const extendEway = async () => {
    if (!ewayTarget || !ewayExtendDraft) return;
    setEwayActionLoading(true);
    try {
      await api.extendEwayBill(ewayTarget.id, { notes: ewayExtendDraft.notes || undefined });
      toast.push(`E-way bill ${ewayTarget.eway_number} extended by 24h`, 'info');
      setEwayTarget(null);
      setEwayExtendDraft(null);
      loadEway();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Extend failed', 'error');
    } finally {
      setEwayActionLoading(false);
    }
  };

  const selectedPeriod = period || (periodsData.data?.periods?.[0]?.period_key || '');

  return (
    <div className="page">
      <PageHeader
        title="GST Compliance & Tax"
        description="Outward supplies, tax liability, GSTR-1 data and e-way bill status for the selected filing period."
      />
      <div className="stats-grid">
        {summary && (
          <>
            <div className="stat tone-cyan">
              <div className="stat-head"><div className="stat-icon"><Receipt size={16} /></div><span className="stat-label">Outward supply</span></div>
              <div className="stat-value">{money(summary.metrics.total_outward_supply, true)}</div>
              <div className="stat-foot"><span className="stat-sub">{int(summary.metrics.invoice_count)} B2B invoices · {monthLabel(summary.period)}</span></div>
            </div>
            <div className="stat tone-emerald">
              <div className="stat-head"><div className="stat-icon"><FileText size={16} /></div><span className="stat-label">Total GST</span></div>
              <div className="stat-value">{money(summary.metrics.total_gst, true)}</div>
              <div className="stat-foot"><span className="stat-sub">CGST {money(summary.metrics.total_cgst, true)} + SGST {money(summary.metrics.total_sgst, true)} + IGST {money(summary.metrics.total_igst, true)}</span></div>
            </div>
            <div className="stat tone-amber">
              <div className="stat-head"><div className="stat-icon"><Calendar size={16} /></div><span className="stat-label">TCS collected</span></div>
              <div className="stat-value">{money(summary.metrics.total_tcs, true)}</div>
              <div className="stat-foot"><span className="stat-sub">TDS {money(summary.metrics.total_tds, true)} · Cess {money(summary.metrics.total_cess, true)}</span></div>
            </div>
            <div className="stat tone-violet">
              <div className="stat-head"><div className="stat-icon"><Truck size={16} /></div><span className="stat-label">Outstanding</span></div>
              <div className="stat-value">{money(summary.accounts.total_outstanding, true)}</div>
              <div className="stat-foot"><span className="stat-sub">{int(summary.accounts.paid_invoice_count)} paid of {int(summary.accounts.total_invoices)} invoices</span></div>
            </div>
          </>
        )}
      </div>

      <Panel
        title="GST compliance & e-way bills"
        sub={period ? `Reporting period: ${monthLabel(period)}` : 'Select a period to view GST reports'}
        tone="cyan"
        actions={
          <div className="row">
            <select className="select" style={{ width: 140 }} value={selectedPeriod} onChange={(e) => setPeriod(e.target.value || null)}>
              {periodsData.data?.periods?.map((p: GstPeriod) => (
                <option key={p.period_key} value={p.period_key}>{p.label} ({p.invoice_count} invoices)</option>
              ))}
            </select>
            <button className="btn sm ghost" onClick={() => { setTab('summary'); loadSummary(); }}><FileText size={14} /> Summary</button>
            <button className="btn sm ghost" onClick={() => { setTab('gstr1'); loadGstr1(); }}><FileText size={14} /> GSTR-1</button>
            <button className="btn sm ghost" onClick={() => { setTab('tcs'); loadTcs(); }}><Calendar size={14} /> TCS/TDS</button>
            <button className="btn sm ghost" onClick={() => { setTab('eway'); loadEway(); }}><Truck size={14} /> E-way bills</button>
            <button className="btn sm ghost" onClick={reload}><RefreshCw size={14} /></button>
          </div>
        }
      >
        {tab === 'summary' && (
          <>
            {summaryLoading ? <SkeletonRows rows={4} height={60} /> : null}
            {summary && (
              <div className="cols-2-even">
                <div className="panel tone-cyan flush" style={{ padding: 16 }}>
                  <div className="panel-title" style={{ marginBottom: 12 }}>GSTR-1 (Outward Supply)</div>
                  <div className="spread">
                    <div className="chip">Total outward supply <b>{money(summary.metrics.total_outward_supply)}</b></div>
                    <div className="chip">Total taxable <b>{money(summary.metrics.total_outward_supply)}</b></div>
                    <div className="chip tone-emerald">CGST <b>{money(summary.metrics.total_cgst)}</b></div>
                    <div className="chip tone-emerald">SGST <b>{money(summary.metrics.total_sgst)}</b></div>
                    <div className="chip tone-amber">IGST <b>{money(summary.metrics.total_igst)}</b></div>
                    <div className="chip tone-amber">Cess <b>{money(summary.metrics.total_cess)}</b></div>
                    <div className="chip tone-violet">Total GST <b>{money(summary.metrics.total_gst)}</b></div>
                    <div className="chip">Invoices <b>{int(summary.metrics.invoice_count)}</b></div>
                    <div className="chip tone-rose">TCS <b>{money(summary.metrics.total_tcs)}</b></div>
                    <div className="chip tone-rose">TDS <b>{money(summary.metrics.total_tds)}</b></div>
                    <div className="chip tone-cyan">Total value <b>{money(summary.metrics.total_value)}</b></div>
                  </div>
                </div>
                <div className="panel tone-amber flush" style={{ padding: 16 }}>
                  <div className="panel-title" style={{ marginBottom: 12 }}>Accounts & e-way bills</div>
                  <div className="spread">
                    <div className="chip tone-rose">Outstanding <b>{money(summary.accounts.total_outstanding)}</b></div>
                    <div className="chip tone-emerald">Paid invoices <b>{int(summary.accounts.paid_invoice_count)}</b></div>
                    <div className="chip">Total invoices <b>{int(summary.accounts.total_invoices)}</b></div>
                    <div className="chip tone-cyan">E-way active <b>{int(summary.eway_bills.active)}</b></div>
                    <div className="chip tone-rose">E-way expired <b>{int(summary.eway_bills.expired)}</b></div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'gstr1' && (
          <>
            {gstr1Loading ? <SkeletonRows rows={4} height={60} /> : null}
            {gstr1 && (
              <>
                <div style={{ marginBottom: 12 }}>
                  <div className="chip">Period <b>{monthLabel(gstr1.period)}</b></div>
                  <div className="chip">From <b>{dateOnly(gstr1.from_date + 'T00:00:00')}</b></div>
                  <div className="chip">To <b>{dateOnly(gstr1.to_date + 'T00:00:00')}</b></div>
                  <div className="chip tone-emerald">Total <b>{money(gstr1.totals.total_outward_supply)}</b></div>
                  <div className="chip tone-emerald">CGST <b>{money(gstr1.totals.total_cgst)}</b></div>
                  <div className="chip tone-emerald">SGST <b>{money(gstr1.totals.total_sgst)}</b></div>
                  <div className="chip tone-amber">IGST <b>{money(gstr1.totals.total_igst)}</b></div>
                  <div className="chip tone-amber">Cess <b>{money(gstr1.totals.total_cess)}</b></div>
                  <div className="chip tone-violet">GST total <b>{money(gstr1.totals.total_gst)}</b></div>
                  <div className="chip">Invoices <b>{int(gstr1.totals.invoice_count)}</b></div>
                  <div className="chip tone-rose">TCS <b>{money(gstr1.totals.total_tcs)}</b></div>
                  <div className="chip tone-rose">TDS <b>{money(gstr1.totals.total_tds)}</b></div>
                  <div className="chip tone-cyan">Total value <b>{money(gstr1.totals.total_value)}</b></div>
                </div>
                <div className="table-wrap" style={{ maxHeight: 400, overflowY: 'auto' }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Date</th>
                        <th>Customer</th>
                        <th>Supply state</th>
                        <th className="num">Taxable</th>
                        <th className="num">CGST</th>
                        <th className="num">SGST</th>
                        <th className="num">IGST</th>
                        <th className="num">Cess</th>
                        <th className="num">TCS</th>
                        <th className="num">TDS</th>
                        <th className="num">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gstr1.rows.map((row: any) => (
                        <tr key={row.invoice_number}>
                          <td className="mono">{row.invoice_number}</td>
                          <td className="muted">{dateOnly(row.invoice_date + 'T00:00:00')}</td>
                          <td className="muted">{row.customer_name}</td>
                          <td className="muted">{row.place_of_supply}</td>
                          <td className="num">{money(row.taxable_value)}</td>
                          <td className="num">{money(row.cgst_amount)} @ {row.cgst_rate}%</td>
                          <td className="num">{money(row.sgst_amount)} @ {row.sgst_rate}%</td>
                          <td className="num">{money(row.igst_amount)} @ {row.igst_rate}%</td>
                          <td className="num">{money(row.cess_amount)}</td>
                          <td className="num tone-rose">{money(row.TCS)}</td>
                          <td className="num tone-rose">{money(row.TDS)}</td>
                          <td className="num strong">{money(row.total_value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}

        {tab === 'tcs' && (
          <>
            {tcsLoading ? <SkeletonRows rows={4} height={60} /> : null}
            {tcs && (
              <>
                <div style={{ marginBottom: 12 }}>
                  <div className="chip">Period <b>{monthLabel(tcs.period)}</b></div>
                  <div className="chip">TCS rate <b>{tcs.tcs_rate * 100}%</b></div>
                  <div className="chip tone-rose">TCS collected <b>{money(tcs.totals.tcs_collected)}</b></div>
                  <div className="chip tone-rose">TCS payable <b>{money(tcs.totals['tcs_payable'])}</b></div>
                  <div className="chip tone-rose">TDS deducted <b>{money(tcs.totals.tds_deducted)}</b></div>
                  <div className="chip tone-amber">Total taxable <b>{money(tcs.totals.total_taxable)}</b></div>
                  <div className="chip">Invoices <b>{int(tcs.totals.invoice_count)}</b></div>
                  <div className="chip tone-cyan">Total value <b>{money(tcs.totals.total_value)}</b></div>
                </div>
                <div className="table-wrap" style={{ maxHeight: 400, overflowY: 'auto' }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Date</th>
                        <th>Customer</th>
                        <th>GSTIN</th>
                        <th className="num">Taxable</th>
                        <th className="num">TCS @0.1%</th>
                        <th className="num">TDS</th>
                        <th className="num">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tcs.details.map((row: any) => (
                        <tr key={row.invoice_number}>
                          <td className="mono">{row.invoice_number}</td>
                          <td className="muted">{dateOnly(row.invoice_date + 'T00:00:00')}</td>
                          <td className="muted">{row.customer_name}</td>
                          <td className="mono dim">{row.customer_gstin || '—'}</td>
                          <td className="num">{money(row.taxable_value)}</td>
                          <td className="num tone-rose">{money(row.tcs_collected)}</td>
                          <td className="num tone-rose">{money(row.tds_deducted)}</td>
                          <td className="num strong">{money(row.total_value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}

        {tab === 'eway' && (
          <>
            <div className="toolbar" style={{ marginBottom: 16 }}>
              <div className="search">
                <Search size={15} />
                <input className="input" placeholder="Filter by status…" value={ewayStatusFilter} onChange={(e) => { setEwayStatusFilter(e.target.value); setEwayPage(1); }} />
              </div>
              <button className="btn sm primary" style={{ marginLeft: 'auto' }} onClick={openEway}><Plus size={15} /> New e-way bill</button>
            </div>
            {ewayLoading ? <SkeletonRows rows={3} height={60} /> : null}
            {ewayData && ewayData.items.length === 0 ? (
              <Empty icon={<Truck size={20} />} title="No e-way bills" sub="Create an e-way bill for inter-state stock movement." />
            ) : null}
            {ewayData && (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>E-way #</th>
                      <th>Document</th>
                      <th>From</th>
                      <th>To</th>
                      <th className="num">Value</th>
                      <th>Vehicle</th>
                      <th>Expires</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ewayData.items.map((bill: EwayBill) => (
                      <tr key={bill.id}>
                        <td className="mono">{bill.eway_number}</td>
                        <td className="muted">{bill.document_number} <span className="dim">({bill.document_type})</span></td>
                        <td className="muted">{bill.from_place || bill.supplier_name || '—'}</td>
                        <td className="muted">{bill.to_place || bill.customer_name || '—'}</td>
                        <td className="num">{money(bill.total_value)}</td>
                        <td className="muted">{bill.vehicle_number || '—'}</td>
                        <td className="muted">
                          {bill.expires_at ? (
                            <span style={{ color: bill.is_expired ? 'var(--rose)' : undefined }}>{dateOnly(bill.expires_at + 'T00:00:00')}{bill.is_expired ? ' (expired)' : ''}</span>
                          ) : '—'}
                        </td>
                        <td>
                          <Badge tone={statusColor(bill.status) as any}>{bill.status}{bill.is_expired ? ' (expired)' : ''}</Badge>
                        </td>
                        <td>
                          <div className="row" style={{ justifyContent: 'flex-end' }}>
                            {bill.status === 'active' && (
                              <>
                                <button className="btn icon sm primary" onClick={() => { setEwayTarget(bill); setEwayExtendDraft({ notes: '' }); }} title="Extend"><RefreshCw size={13} /></button>
                                <button className="btn icon sm ghost" onClick={() => openEwayEdit(bill)} title="Edit"><Eye size={13} /></button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {(ewayData?.pages ?? 1) > 1 && (
                  <div className="pagination">
                    {Array.from({ length: Math.min(5, ewayData.pages) }, (_, i) => {
                      const page = ewayPage - 2 + i;
                      return page >= 1 && page <= ewayData.pages ? (
                        <button key={page} className={`page-num${page === ewayData.page ? ' active' : ''}`} onClick={() => { setEwayPage(page); loadEway(); }}>{page}</button>
                      ) : null;
                    }).filter(Boolean)}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </Panel>

      <Modal open={!!ewayDraft} onClose={() => setEwayDraft(null)} title={ewayDraft?.document_number ? `E-way bill ${ewayDraft.document_number}` : 'New e-way bill'} sub="generate an e-way bill for stock movement" size="lg" footer={
        <>
          <button className="btn ghost" onClick={() => setEwayDraft(null)}>Cancel</button>
          <button className="btn primary" style={{ marginLeft: 'auto' }} onClick={submitEway} disabled={ewaySaving}>{ewaySaving ? 'Creating…' : 'Create e-way bill'}</button>
        </>
      }>
        {ewayDraft && (
          <div className="form-grid">
            <Field label="Document number" span>
              <input className="input" value={ewayDraft.document_number} placeholder="INV-1023" onChange={(e) => setEwayDraft({ ...ewayDraft, document_number: e.target.value })} />
            </Field>
            <Field label="Document type">
              <select className="select" value={ewayDraft.document_type} onChange={(e) => setEwayDraft({ ...ewayDraft, document_type: e.target.value })}>
                <option value="invoice">Invoice</option>
                <option value="challan">Challan</option>
                <option value="bill_of_entry">Bill of entry</option>
              </select>
            </Field>
            <Field label="Supplier">
              <select className="select" value={ewayDraft.supplier_id} onChange={(e) => {
                const val = e.target.value;
                // fetch supplier
                if (val) {
                  api.supplier(Number(val)).then((s: any) => {
                    setEwayDraft((d) => d ? {
                      ...d,
                      supplier_name: s.name || '',
                      supplier_gstin: s.gstin || '',
                    } : d);
                  }).catch(() => {});
                }
                setEwayDraft({ ...ewayDraft, supplier_id: val });
              }}>
                <option value="">Select supplier…</option>
              </select>
            </Field>
            {ewayDraft.supplier_id && <Field label="Supplier GSTIN"><input className="input" value={ewayDraft.supplier_gstin} readOnly style={{ opacity: 0.7 }} /></Field>}
            <Field label="Customer">
              <select className="select" value={ewayDraft.customer_id} onChange={(e) => {
                const val = e.target.value;
                if (val) {
                  api.customer(Number(val)).then((c: any) => {
                    setEwayDraft((d) => d ? {
                      ...d,
                      customer_name: c.name || '',
                      customer_gstin: c.gstin || '',
                    } : d);
                  }).catch(() => {});
                }
                setEwayDraft({ ...ewayDraft, customer_id: val });
              }}>
                <option value="">Select customer…</option>
              </select>
            </Field>
            {ewayDraft.customer_id && <Field label="Customer GSTIN"><input className="input" value={ewayDraft.customer_gstin} readOnly style={{ opacity: 0.7 }} /></Field>}
            <Field label="From place">
              <input className="input" value={ewayDraft.from_place} placeholder="Bengaluru, Karnataka" onChange={(e) => setEwayDraft({ ...ewayDraft, from_place: e.target.value })} />
            </Field>
            <Field label="To place">
              <input className="input" value={ewayDraft.to_place} placeholder="Delhi" onChange={(e) => setEwayDraft({ ...ewayDraft, to_place: e.target.value })} />
            </Field>
            <Field label="Vehicle number">
              <input className="input" value={ewayDraft.vehicle_number} placeholder="DL-01-AB-1234" onChange={(e) => setEwayDraft({ ...ewayDraft, vehicle_number: e.target.value.toUpperCase() })} />
            </Field>
            <Field label="Transport type">
              <select className="select" value={ewayDraft.transport_type} onChange={(e) => setEwayDraft({ ...ewayDraft, transport_type: e.target.value })}>
                <option value="road">Road</option>
                <option value="rail">Rail</option>
                <option value="air">Air</option>
                <option value="ship">Ship</option>
              </select>
            </Field>
            <Field label="Distance (km)">
              <input className="input" type="number" min="0" value={ewayDraft.distance} placeholder="200" onChange={(e) => setEwayDraft({ ...ewayDraft, distance: e.target.value })} />
            </Field>
            <Field label="Reason">
              <select className="select" value={ewayDraft.reason} onChange={(e) => setEwayDraft({ ...ewayDraft, reason: e.target.value })}>
                <option value="">Select reason…</option>
                <option value="Sales">Sales</option>
                <option value="Purchase">Purchase</option>
                <option value="Stock transfer">Stock transfer</option>
                <option value="Return">Return</option>
                <option value="Sample">Sample</option>
              </select>
            </Field>
            <Field label="Total value (₹)" span>
              <input className="input" type="number" min="0.01" step="0.01" value={ewayDraft.total_value} onChange={(e) => setEwayDraft({ ...ewayDraft, total_value: e.target.value })} />
            </Field>
            <Field label="Notes" span>
              <textarea className="textarea" rows={2} value={ewayDraft.notes} onChange={(e) => setEwayDraft({ ...ewayDraft, notes: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>

      <Modal open={!!ewayTarget && !!ewayExtendDraft} onClose={() => { setEwayTarget(null); setEwayExtendDraft(null); }} title={`Extend e-way bill ${ewayTarget?.eway_number}`} sub={ewayTarget ? `Expires ${ewayTarget.expires_at ? dateOnly(ewayTarget.expires_at + 'T00:00:00') : '—'}` : ''} size="sm" footer={
        <>
          <button className="btn ghost" onClick={() => { setEwayTarget(null); setEwayExtendDraft(null); }}>Cancel</button>
          <button className="btn primary" style={{ marginLeft: 'auto' }} onClick={extendEway} disabled={ewayActionLoading}>{ewayActionLoading ? 'Extending…' : 'Extend 24h'}</button>
        </>
      }>
        {ewayTarget && ewayExtendDraft && (
          <Field label="Notes">
            <textarea className="textarea" rows={2} value={ewayExtendDraft.notes} onChange={(e) => setEwayExtendDraft({ ...ewayExtendDraft, notes: e.target.value })} />
          </Field>
        )}
        <p className="muted" style={{ fontSize: 12 }}>E-way bill will be extended by 24 hours from now.</p>
      </Modal>
    </div>
  );
}
