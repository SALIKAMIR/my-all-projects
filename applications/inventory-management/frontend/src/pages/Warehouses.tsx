import { useState } from 'react';
import { ArrowRightLeft, CheckCircle2, ClipboardCheck, Layers, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { useToast } from '../components/Toast';
import { money, int, dateTime } from '../lib/format';
import { Panel, Modal, EmptyState } from '../components/ui';
import type { StockReconciliationSession } from '../types';

export default function Warehouses() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'warehouses' | 'transfers' | 'reconciliation' | 'locations'>('warehouses');

  // Warehouses state
  const { data: whData, refresh: refreshWh } = useApi(() => api.warehouses({ limit: 50 }));
  const [warehouseModal, setWarehouseModal] = useState(false);
  const [whForm, setWhForm] = useState({ name: '', code: '', address: '', city: '', state: '', pincode: '', contact_name: '', phone: '' });

  // Transfers state
  const { data: transferData, refresh: refreshTransfers } = useApi(() => api.transfers({ limit: 50 }));
  const [transferModal, setTransferModal] = useState(false);
  const [transferForm, setTransferForm] = useState({ from_warehouse_id: '', to_warehouse_id: '', notes: '', items: [] as { product_id: number; quantity: number }[] });
  const { data: transferSource } = useApi(
    () => (transferForm.from_warehouse_id ? api.warehouse(Number(transferForm.from_warehouse_id)) : Promise.resolve(null)),
    [transferForm.from_warehouse_id],
  );

  // Reconciliation state
  const { data: reconData, refresh: refreshRecon } = useApi(() => api.reconciliationSessions());
  const [reconModal, setReconModal] = useState(false);
  const [selectedWhForRecon, setSelectedWhForRecon] = useState('');
  const [activeReconDetail, setActiveReconDetail] = useState<{ session: StockReconciliationSession; items: any[] } | null>(null);

  // Locations state
  const [selectedWhForLocations, setSelectedWhForLocations] = useState<number | null>(null);
  const { data: locationsData, refresh: refreshLocations } = useApi(
    () => selectedWhForLocations ? api.warehouseLocations(selectedWhForLocations) : Promise.resolve({ items: [] }),
    [selectedWhForLocations]
  );
  const [locModal, setLocModal] = useState(false);
  const [locForm, setLocForm] = useState({ zone: 'Main', aisle: 'A', rack: '01', shelf: '1', bin: '01', capacity: 100 });

  const [isBusy, setIsBusy] = useState(false);

  const warehouses = whData?.items || [];
  const transfers = transferData?.items || [];
  const sourceProducts = transferSource?.products || [];
  const reconciliations = reconData?.items || [];

  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whForm.name || !whForm.code) {
      toast.show('Warehouse name and code are mandatory.', 'warning');
      return;
    }
    setIsBusy(true);
    try {
      await api.createWarehouse(whForm);
      toast.show('Warehouse added to facility network.', 'emerald');
      setWarehouseModal(false);
      setWhForm({ name: '', code: '', address: '', city: '', state: '', pincode: '', contact_name: '', phone: '' });
      refreshWh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to create warehouse', 'rose');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateRecon = async () => {
    if (!selectedWhForRecon) {
      toast.show('Select a target warehouse.', 'warning');
      return;
    }
    setIsBusy(true);
    try {
      await api.createReconciliationSession({ warehouse_id: Number(selectedWhForRecon) });
      toast.show('Stock reconciliation counting session initiated.', 'emerald');
      setReconModal(false);
      refreshRecon();
    } catch (err: any) {
      toast.show(err.message || 'Failed to start session', 'rose');
    } finally {
      setIsBusy(false);
    }
  };

  const handleInspectRecon = async (id: number) => {
    try {
      const res = await api.reconciliationDetails(id);
      setActiveReconDetail(res);
    } catch (err: any) {
      toast.show('Failed to load session details', 'rose');
    }
  };

  const handleCommitRecon = async (id: number) => {
    setIsBusy(true);
    try {
      await api.commitReconciliation(id);
      toast.show('Reconciliation committed to stock ledger.', 'emerald');
      setActiveReconDetail(null);
      refreshRecon();
      refreshWh();
    } catch (err: any) {
      toast.show(err.message || 'Commit failed', 'rose');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferForm.from_warehouse_id || !transferForm.to_warehouse_id) {
      toast.show('Select both source and destination warehouses.', 'warning');
      return;
    }
    if (transferForm.from_warehouse_id === transferForm.to_warehouse_id) {
      toast.show('Source and destination must be different.', 'warning');
      return;
    }
    const items = transferForm.items.filter((item) => item.product_id && item.quantity > 0);
    if (!items.length) {
      toast.show('Add at least one transfer line.', 'warning');
      return;
    }
    setIsBusy(true);
    try {
      await api.createTransfer({
        from_warehouse_id: Number(transferForm.from_warehouse_id),
        to_warehouse_id: Number(transferForm.to_warehouse_id),
        notes: transferForm.notes,
        items,
      });
      toast.show('Stock transfer created as pending.', 'emerald');
      setTransferModal(false);
      setTransferForm({ from_warehouse_id: '', to_warehouse_id: '', notes: '', items: [] });
      refreshTransfers();
    } catch (err: any) {
      toast.show(err.message || 'Failed to create transfer', 'rose');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCompleteTransfer = async (id: number) => {
    setIsBusy(true);
    try {
      await api.completeTransfer(id);
      toast.show('Transfer completed and stock moved.', 'emerald');
      refreshTransfers();
      refreshWh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to complete transfer', 'rose');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCancelTransfer = async (id: number) => {
    setIsBusy(true);
    try {
      await api.cancelTransfer(id);
      toast.show('Transfer cancelled.', 'info');
      refreshTransfers();
    } catch (err: any) {
      toast.show(err.message || 'Failed to cancel transfer', 'rose');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWhForLocations) return;
    setIsBusy(true);
    try {
      await api.createWarehouseLocation(selectedWhForLocations, locForm);
      toast.show('Storage location bin defined.', 'emerald');
      setLocModal(false);
      refreshLocations();
    } catch (err: any) {
      toast.show(err.message || 'Failed to add location', 'rose');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="page">
      {/* Top Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Advanced Warehouse Operations</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Multi-facility locations, storage hierarchy (Zone/Aisle/Bin), inter-warehouse transfers, and physical cycle count reconciliation.
          </p>
        </div>

        <div className="toolbar">
          <button className="btn sm primary" onClick={() => setWarehouseModal(true)}>
            <Plus size={14} />
            <span>New Warehouse Facility</span>
          </button>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="tabs">
        <button
          className={`tab ${activeTab === 'warehouses' ? 'active' : ''}`}
          onClick={() => setActiveTab('warehouses')}
        >
          Warehouses & Valuation ({warehouses.length})
        </button>
        <button
          className={`tab ${activeTab === 'transfers' ? 'active' : ''}`}
          onClick={() => setActiveTab('transfers')}
        >
          Inter-Warehouse Transfers ({transfers.length})
        </button>
        <button
          className={`tab ${activeTab === 'reconciliation' ? 'active' : ''}`}
          onClick={() => setActiveTab('reconciliation')}
        >
          Stock Reconciliation & Audit ({reconciliations.length})
        </button>
        <button
          className={`tab ${activeTab === 'locations' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('locations');
            if (!selectedWhForLocations && warehouses.length > 0) {
              setSelectedWhForLocations(warehouses[0].id);
            }
          }}
        >
          Bin & Location Hierarchy
        </button>
      </div>

      {/* Tab 1: Warehouses Directory */}
      {activeTab === 'warehouses' ? (
        <Panel title="Operating Warehouses & Valuation" flush>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Facility Name</th>
                  <th>Code</th>
                  <th>Location / City</th>
                  <th className="num">Stock Units</th>
                  <th className="num">Stock Valuation</th>
                  <th>Contact</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {warehouses.map((w) => (
                  <tr key={w.id}>
                    <td>
                      <div className="cell-main">
                        <div className="avatar-emoji">🏬</div>
                        <div>
                          <div className="cell-title">{w.name}</div>
                          <div className="cell-sub">{w.address || 'Address unlisted'}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="badge" style={{ fontFamily: 'var(--font-mono)' }}>{w.code}</span>
                    </td>
                    <td>{w.city || '—'}, {w.state || '—'}</td>
                    <td className="num" style={{ fontWeight: 600 }}>{int(w.total_units || 0)} units</td>
                    <td className="num" style={{ fontWeight: 700, color: 'var(--surface-secondary)' }}>
                      {money(w.stock_value || 0)}
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {w.contact_name ? `${w.contact_name} (${w.phone || 'No phone'})` : '—'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="btn sm ghost"
                        onClick={() => {
                          setSelectedWhForLocations(w.id);
                          setActiveTab('locations');
                        }}
                      >
                        Storage Bins
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

      {/* Tab 2: Inter-Warehouse Transfers */}
      {activeTab === 'transfers' ? (
        <Panel
          title="Stock Transfers"
          actions={
            <button
              className="btn sm primary"
              onClick={() => {
                setTransferForm({
                  from_warehouse_id: warehouses[0] ? String(warehouses[0].id) : '',
                  to_warehouse_id: warehouses[1] ? String(warehouses[1].id) : '',
                  notes: '',
                  items: [],
                });
                setTransferModal(true);
              }}
            >
              <ArrowRightLeft size={14} />
              <span>New Transfer</span>
            </button>
          }
          flush
        >
          {transfers.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Transfer ID</th>
                    <th>Source Warehouse</th>
                    <th>Destination</th>
                    <th className="num">Quantity</th>
                    <th>Status</th>
                    <th>Initiated At</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {transfers.map((t) => (
                    <tr key={t.id}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{t.transfer_number}</td>
                      <td>{t.from_warehouse_name}</td>
                      <td>{t.to_warehouse_name}</td>
                      <td className="num" style={{ fontWeight: 600 }}>{t.total_qty} units</td>
                      <td>
                        <span className={`badge ${t.status === 'completed' ? 'active' : t.status === 'cancelled' ? 'danger' : 'warning'}`}>
                          {t.status?.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{dateTime(t.created_at)}</td>
                      <td style={{ textAlign: 'right' }}>
                        {t.status === 'pending' ? (
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button className="btn sm" onClick={() => handleCompleteTransfer(t.id)} disabled={isBusy}>
                              <CheckCircle2 size={13} /> Complete
                            </button>
                            <button className="btn sm ghost" onClick={() => handleCancelTransfer(t.id)} disabled={isBusy}>
                              Cancel
                            </button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No Transfers Recorded" sub="No inter-facility stock shipments currently active." />
          )}
        </Panel>
      ) : null}

      {/* Tab 3: Stock Reconciliation Sessions */}
      {activeTab === 'reconciliation' ? (
        <Panel
          title="Stock Physical Reconciliation Sessions"
          sub="Compare counted physical quantities with book inventory and post controlled adjustments."
          actions={
            <button className="btn sm primary" onClick={() => setReconModal(true)}>
              <ClipboardCheck size={14} />
              <span>Start Count Session</span>
            </button>
          }
          flush
        >
          {reconciliations.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Session Code</th>
                    <th>Warehouse</th>
                    <th>Auditor</th>
                    <th className="num">Products Checked</th>
                    <th className="num">Discrepancies</th>
                    <th className="num">Variance Cost</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reconciliations.map((r) => (
                    <tr key={r.id}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{r.session_code}</td>
                      <td>{r.warehouse_name} ({r.warehouse_code})</td>
                      <td>{r.conducted_by}</td>
                      <td className="num">{r.total_items} items</td>
                      <td className="num" style={{ fontWeight: 600, color: r.total_discrepant_items > 0 ? 'var(--accent-amber)' : 'inherit' }}>
                        {r.total_discrepant_items} items
                      </td>
                      <td className="num" style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', color: r.total_variance_cost < 0 ? 'var(--rose)' : 'inherit' }}>
                        {money(r.total_variance_cost)}
                      </td>
                      <td>
                        <span className={`badge ${r.status === 'approved' ? 'active' : 'warning'}`}>
                          {r.status?.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="btn sm" onClick={() => handleInspectRecon(r.id)}>
                          Inspect & Reconcile
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<ClipboardCheck size={32} />}
              title="No Reconciliation Sessions"
              sub="Initiate an inventory cycle count session to verify stock accuracy against physical inventory."
              action={
                <button className="btn sm primary" onClick={() => setReconModal(true)}>
                  <Plus size={13} />
                  <span>Start Audit Count</span>
                </button>
              }
            />
          )}
        </Panel>
      ) : null}

      {/* Tab 4: Warehouse Locations & Bins */}
      {activeTab === 'locations' ? (
        <Panel
          title="Warehouse Location & Bin Hierarchy"
          sub="Zone -> Aisle -> Rack -> Shelf -> Bin location definitions"
          actions={
            <div style={{ display: 'flex', gap: 8 }}>
              <select
                className="select"
                style={{ width: 200 }}
                value={selectedWhForLocations || ''}
                onChange={(e) => setSelectedWhForLocations(Number(e.target.value))}
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
                ))}
              </select>
              <button className="btn sm primary" onClick={() => setLocModal(true)} disabled={!selectedWhForLocations}>
                <Plus size={14} />
                <span>Add Storage Bin</span>
              </button>
            </div>
          }
          flush
        >
          {locationsData?.items?.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Location Bin Address</th>
                    <th>Zone</th>
                    <th>Aisle</th>
                    <th>Rack</th>
                    <th>Shelf</th>
                    <th>Bin</th>
                    <th>Capacity</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {locationsData.items.map((loc) => (
                    <tr key={loc.id}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                        {loc.barcode || `${loc.zone}-${loc.aisle}-${loc.rack}-${loc.shelf}-${loc.bin}`}
                      </td>
                      <td>{loc.zone}</td>
                      <td>{loc.aisle}</td>
                      <td>{loc.rack}</td>
                      <td>{loc.shelf}</td>
                      <td>{loc.bin}</td>
                      <td>{loc.capacity} units</td>
                      <td>
                        <span className="badge active">ACTIVE</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<Layers size={32} />}
              title="No Storage Bins Defined"
              sub="Define aisles, racks, and bin addresses for this facility to enable high-precision put-away and picking."
              action={
                <button className="btn sm primary" onClick={() => setLocModal(true)}>
                  <Plus size={13} />
                  <span>Define Bin Location</span>
                </button>
              }
            />
          )}
        </Panel>
      ) : null}

      {/* Start Reconciliation Modal */}
      <Modal
        open={reconModal}
        onClose={() => setReconModal(false)}
        title="Start Physical Inventory Count"
        sub="Creates a snapshot of expected stock levels for line-by-line verification."
        size="sm"
        footer={
          <>
            <button className="btn" onClick={() => setReconModal(false)} disabled={isBusy}>
              Cancel
            </button>
            <button className="btn primary" onClick={handleCreateRecon} disabled={isBusy}>
              {isBusy ? 'Initializing...' : 'Start Session'}
            </button>
          </>
        }
      >
        <div className="field">
          <label className="label">Target Warehouse Facility *</label>
          <select
            className="select"
            value={selectedWhForRecon}
            onChange={(e) => setSelectedWhForRecon(e.target.value)}
          >
            <option value="">Select facility to audit...</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
            ))}
          </select>
        </div>
      </Modal>

      {/* Inspect Reconciliation Session Detail Modal */}
      <Modal
        open={Boolean(activeReconDetail)}
        onClose={() => setActiveReconDetail(null)}
        title={`Reconciliation: ${activeReconDetail?.session?.session_code}`}
        sub={`Warehouse: ${activeReconDetail?.session?.warehouse_name}`}
        size="lg"
        footer={
          <>
            <button className="btn" onClick={() => setActiveReconDetail(null)}>
              Close
            </button>
            {activeReconDetail?.session?.status !== 'approved' ? (
              <button
                className="btn primary"
                onClick={() => handleCommitRecon(activeReconDetail!.session.id)}
                disabled={isBusy}
              >
                {isBusy ? 'Posting to Ledger...' : 'Approve & Commit Adjustments'}
              </button>
            ) : null}
          </>
        }
      >
        {activeReconDetail ? (
          <div>
            <div className="stats-grid" style={{ marginBottom: 16 }}>
              <div className="stat" style={{ padding: 12 }}>
                <div className="stat-label">Total SKUs Counted</div>
                <div className="stat-value">{activeReconDetail.session.total_items}</div>
              </div>
              <div className="stat" style={{ padding: 12 }}>
                <div className="stat-label">Discrepant Lines</div>
                <div className="stat-value">{activeReconDetail.session.total_discrepant_items}</div>
              </div>
              <div className="stat" style={{ padding: 12 }}>
                <div className="stat-label">Net Variance Cost</div>
                <div className="stat-value">{money(activeReconDetail.session.total_variance_cost)}</div>
              </div>
            </div>

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th className="num">Expected</th>
                    <th className="num">Physical Count</th>
                    <th className="num">Variance</th>
                    <th>Reason Code</th>
                  </tr>
                </thead>
                <tbody>
                  {activeReconDetail.items.map((it) => (
                    <tr key={it.id}>
                      <td style={{ fontWeight: 600 }}>{it.product_name}</td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{it.sku}</td>
                      <td className="num">{it.expected_qty} {it.unit}</td>
                      <td className="num" style={{ fontWeight: 700 }}>
                        {activeReconDetail.session.status !== 'approved' ? (
                          <input
                            type="number"
                            style={{ width: 70, textAlign: 'right', padding: '2px 4px' }}
                            defaultValue={it.counted_qty}
                            onBlur={async (e) => {
                              const val = Number(e.target.value);
                              if (val !== it.counted_qty) {
                                await api.updateReconciliationItem(it.id, { counted_qty: val });
                                handleInspectRecon(activeReconDetail.session.id);
                              }
                            }}
                          />
                        ) : (
                          `${it.counted_qty} ${it.unit}`
                        )}
                      </td>
                      <td className="num" style={{ fontWeight: 700, color: it.variance_qty < 0 ? 'var(--rose)' : it.variance_qty > 0 ? 'var(--teal)' : 'inherit' }}>
                        {it.variance_qty > 0 ? `+${it.variance_qty}` : it.variance_qty}
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{it.reason_code || 'count_update'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* New Stock Transfer Modal */}
      <Modal
        open={transferModal}
        onClose={() => setTransferModal(false)}
        title="Inter-Warehouse Stock Transfer"
        sub="Create a pending transfer, then complete it when the stock physically moves."
        size="lg"
        footer={
          <>
            <button className="btn" onClick={() => setTransferModal(false)} disabled={isBusy}>Cancel</button>
            <button className="btn primary" onClick={handleCreateTransfer} disabled={isBusy}>
              {isBusy ? 'Creating...' : 'Create Transfer'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateTransfer} className="form-grid">
          <div className="field">
            <label className="label">From Warehouse *</label>
            <select
              className="select"
              required
              value={transferForm.from_warehouse_id}
              onChange={(e) => setTransferForm((prev) => ({ ...prev, from_warehouse_id: e.target.value, items: [] }))}
            >
              <option value="">Select source...</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label">To Warehouse *</label>
            <select
              className="select"
              required
              value={transferForm.to_warehouse_id}
              onChange={(e) => setTransferForm((prev) => ({ ...prev, to_warehouse_id: e.target.value }))}
            >
              <option value="">Select destination...</option>
              {warehouses.filter((warehouse) => String(warehouse.id) !== transferForm.from_warehouse_id).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>
              ))}
            </select>
          </div>

          <div className="field span-2">
            <div className="between" style={{ marginBottom: 6 }}>
              <label className="label">Transfer Lines *</label>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => setTransferForm((prev) => ({ ...prev, items: [...prev.items, { product_id: 0, quantity: 1 }] }))}
                disabled={!transferForm.from_warehouse_id}
              >
                <Plus size={13} /> Add line
              </button>
            </div>
            {transferForm.items.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {transferForm.items.map((item, index) => {
                  const source = sourceProducts.find((product) => product.product_id === item.product_id);
                  return (
                    <div key={index} className="row" style={{ gap: 8 }}>
                      <select
                        className="select"
                        style={{ flex: 1 }}
                        value={item.product_id || ''}
                        onChange={(e) => setTransferForm((prev) => ({
                          ...prev,
                          items: prev.items.map((line, i) => (i === index ? { ...line, product_id: Number(e.target.value) } : line)),
                        }))}
                      >
                        <option value="">Select product...</option>
                        {sourceProducts.map((product) => (
                          <option key={product.product_id} value={product.product_id}>
                            {product.sku} · {product.name} — {product.stock} available
                          </option>
                        ))}
                      </select>
                      <input
                        className="input line-input"
                        type="number"
                        min="1"
                        max={source?.stock ?? undefined}
                        value={item.quantity}
                        onChange={(e) => setTransferForm((prev) => ({
                          ...prev,
                          items: prev.items.map((line, i) => (i === index ? { ...line, quantity: Number(e.target.value) } : line)),
                        }))}
                      />
                      <button
                        type="button"
                        className="btn icon sm ghost"
                        onClick={() => setTransferForm((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }))}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="muted" style={{ fontSize: 12 }}>Add a line after choosing the source warehouse.</div>
            )}
          </div>

          <div className="field span-2">
            <label className="label">Notes</label>
            <textarea
              className="textarea"
              value={transferForm.notes}
              onChange={(e) => setTransferForm((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="Dispatch reference, vehicle, or receiving instructions..."
            />
          </div>
        </form>
      </Modal>

      {/* New Warehouse Facility Modal */}
      <Modal
        open={warehouseModal}
        onClose={() => setWarehouseModal(false)}
        title="Add Warehouse Facility"
        sub="Register an operational warehouse, distribution center, or retail store."
        size="md"
        footer={
          <>
            <button className="btn" onClick={() => setWarehouseModal(false)} disabled={isBusy}>
              Cancel
            </button>
            <button className="btn primary" onClick={handleCreateWarehouse} disabled={isBusy}>
              {isBusy ? 'Saving...' : 'Register Warehouse'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateWarehouse} className="form-grid">
          <div className="field">
            <label className="label">Warehouse Name *</label>
            <input
              type="text"
              required
              className="input"
              value={whForm.name}
              onChange={(e) => setWhForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Central Distribution Hub"
            />
          </div>
          <div className="field">
            <label className="label">Facility Code *</label>
            <input
              type="text"
              required
              className="input"
              value={whForm.code}
              onChange={(e) => setWhForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
              placeholder="e.g. WH-BGLR-01"
            />
          </div>
          <div className="field span-2">
            <label className="label">Address</label>
            <input
              type="text"
              className="input"
              value={whForm.address}
              onChange={(e) => setWhForm((p) => ({ ...p, address: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">City</label>
            <input
              type="text"
              className="input"
              value={whForm.city}
              onChange={(e) => setWhForm((p) => ({ ...p, city: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">State</label>
            <input
              type="text"
              className="input"
              value={whForm.state}
              onChange={(e) => setWhForm((p) => ({ ...p, state: e.target.value }))}
            />
          </div>
        </form>
      </Modal>

      {/* New Location Bin Modal */}
      <Modal
        open={locModal}
        onClose={() => setLocModal(false)}
        title="Define Storage Location Bin"
        sub="Register warehouse location coordinates for accurate stock placement."
        size="sm"
        footer={
          <>
            <button className="btn" onClick={() => setLocModal(false)} disabled={isBusy}>
              Cancel
            </button>
            <button className="btn primary" onClick={handleCreateLocation} disabled={isBusy}>
              {isBusy ? 'Saving...' : 'Add Storage Bin'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateLocation} className="form-grid">
          <div className="field">
            <label className="label">Zone</label>
            <input
              type="text"
              className="input"
              value={locForm.zone}
              onChange={(e) => setLocForm((p) => ({ ...p, zone: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Aisle</label>
            <input
              type="text"
              className="input"
              value={locForm.aisle}
              onChange={(e) => setLocForm((p) => ({ ...p, aisle: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Rack</label>
            <input
              type="text"
              className="input"
              value={locForm.rack}
              onChange={(e) => setLocForm((p) => ({ ...p, rack: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Shelf</label>
            <input
              type="text"
              className="input"
              value={locForm.shelf}
              onChange={(e) => setLocForm((p) => ({ ...p, shelf: e.target.value }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Bin / Coordinate *</label>
            <input
              type="text"
              required
              className="input"
              value={locForm.bin}
              onChange={(e) => setLocForm((p) => ({ ...p, bin: e.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
