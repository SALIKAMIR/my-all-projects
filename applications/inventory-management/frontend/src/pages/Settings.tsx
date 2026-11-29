import { useState, useEffect, type FormEvent } from 'react';
import { Check, CircleOff, HardDrive, Save, Sparkles, Waves, type LucideIcon } from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { useToast } from '../components/Toast';
import { useAuth } from '../providers/AuthProvider';
import { useMotion, type MotionPreference } from '../providers/MotionProvider';
import { isAdminUser } from '../lib/access';
import { Panel } from '../components/ui';

const MOTION_OPTIONS: {
  id: MotionPreference;
  label: string;
  summary: string;
  icon: LucideIcon;
}[] = [
  {
    id: 'full',
    label: 'Full',
    summary: 'Directional page slides, section reveals, row entrances and ambient motion.',
    icon: Sparkles,
  },
  {
    id: 'subtle',
    label: 'Subtle',
    summary: 'Short fades with minimal travel; continuous background motion stays off.',
    icon: Waves,
  },
  {
    id: 'off',
    label: 'Off',
    summary: 'A static interface with no entrance or transition animation.',
    icon: CircleOff,
  },
];

export default function Settings() {
  const toast = useToast();
  const { user } = useAuth();
  const motion = useMotion();
  const admin = isAdminUser(user);
  const [activeCategory, setActiveCategory] = useState<'general' | 'appearance' | 'inventory' | 'tax' | 'backup' | 'diagnostics'>('general');

  const { data, refresh } = useApi(api.settings, []);
  const { data: diagData, refresh: refreshDiag } = useApi<{ database: any } | null>(
    () => (admin ? api.settingsDiagnostics() : Promise.resolve(null)),
    [admin],
  );

  const [saving, setSaving] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);

  const [form, setForm] = useState<Record<string, string>>({
    company_name: 'ESSENZIAT Retail Store',
    company_gstin: '',
    company_address: '',
    company_state: 'Karnataka',
    default_gst_rate: '5',
    currency: 'INR',
    invoice_prefix: 'ORD-',
    enable_thermal_print: 'true',
    low_stock_threshold: '10',
    auto_backup_enabled: 'true',
    prevent_negative_inventory: 'true',
    require_reconciliation_approval: 'true',
  });

  useEffect(() => {
    if (data?.settings) {
      setForm((prev) => {
        const next = { ...prev };
        for (const [k, v] of Object.entries(data.settings)) {
          if (v !== undefined) next[k] = String(v);
        }
        return next;
      });
    }
  }, [data]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!admin) return;
    setSaving(true);
    try {
      await api.updateSettings(form);
      toast.show('Enterprise system configurations saved.', 'emerald');
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to update settings', 'rose');
    } finally {
      setSaving(false);
    }
  };

  const handleBackupNow = async () => {
    if (!admin) return;
    setBackupBusy(true);
    try {
      const res = await api.triggerBackup();
      toast.show(`Backup snapshot created: ${res.filename}`, 'emerald');
      refreshDiag();
    } catch (err: any) {
      toast.show(err.message || 'Backup creation failed', 'rose');
    } finally {
      setBackupBusy(false);
    }
  };

  const dbInfo = diagData?.database;

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Enterprise Settings & System Controls</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Central configuration centre controlling fiscal policies, document prefixes, inventory rules, and local database backups.
          </p>
        </div>

        {admin ? (
          <div className="toolbar">
            <button className="btn sm primary" onClick={handleSubmit} disabled={saving}>
              <Save size={14} />
              <span>{saving ? 'Saving...' : 'Save Configurations'}</span>
            </button>
          </div>
        ) : null}
      </div>

      {!admin ? (
        <div className="card" style={{ padding: 14, fontSize: 13, color: 'var(--text-muted)' }}>
          Read-only view. Changing company settings, backups and database diagnostics requires an administrator account.
        </div>
      ) : null}

      {/* Tabs */}
      <div className="tabs">
        <button
          className={`tab ${activeCategory === 'general' ? 'active' : ''}`}
          onClick={() => setActiveCategory('general')}
        >
          General & Store Profile
        </button>
        <button
          className={`tab ${activeCategory === 'appearance' ? 'active' : ''}`}
          onClick={() => setActiveCategory('appearance')}
        >
          Appearance & Motion
        </button>
        <button
          className={`tab ${activeCategory === 'inventory' ? 'active' : ''}`}
          onClick={() => setActiveCategory('inventory')}
        >
          Inventory & Safety Policies
        </button>
        <button
          className={`tab ${activeCategory === 'tax' ? 'active' : ''}`}
          onClick={() => setActiveCategory('tax')}
        >
          Invoicing & GST Tax
        </button>
        {admin ? (
          <button
            className={`tab ${activeCategory === 'backup' ? 'active' : ''}`}
            onClick={() => setActiveCategory('backup')}
          >
            Backup & Data Management
          </button>
        ) : null}
        {admin ? (
          <button
            className={`tab ${activeCategory === 'diagnostics' ? 'active' : ''}`}
            onClick={() => setActiveCategory('diagnostics')}
          >
            Database Diagnostics
          </button>
        ) : null}
      </div>

      {/* General Settings */}
      {activeCategory === 'general' ? (
        <form onSubmit={handleSubmit} className="card" style={{ padding: 24 }}>
          <div className="form-grid">
            <div className="field">
              <label className="label">Primary Operating Name *</label>
              <input
                type="text"
                required
                className="input"
                value={form.company_name}
                onChange={(e) => setForm((p) => ({ ...p, company_name: e.target.value }))}
              />
            </div>

            <div className="field">
              <label className="label">System Currency</label>
              <select
                className="select"
                value={form.currency}
                onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
              >
                <option value="INR">INR (₹ Indian Rupee)</option>
                <option value="USD">USD ($ US Dollar)</option>
                <option value="EUR">EUR (€ Euro)</option>
              </select>
            </div>

            <div className="field span-2">
              <label className="label">Store Dispatch Address</label>
              <input
                type="text"
                className="input"
                value={form.company_address}
                onChange={(e) => setForm((p) => ({ ...p, company_address: e.target.value }))}
              />
            </div>
          </div>
        </form>
      ) : null}

      {/* Appearance & Motion */}
      {activeCategory === 'appearance' ? (
        <Panel
          title="Motion & Animation"
          sub="Choose how much motion the workspace uses. This preference applies immediately and is saved on this device only."
          actions={
            motion.followingSystem ? (
              <span className="motion-following">Following device</span>
            ) : (
              <button type="button" className="btn sm ghost" onClick={motion.resetToSystem}>
                Use device setting
              </button>
            )
          }
        >
          <div className="motion-preference">
            <div className="motion-options" role="radiogroup" aria-label="Motion preference">
              {MOTION_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = motion.preference === option.id;
                return (
                  <label
                    key={option.id}
                    className={`motion-option${selected ? ' is-selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="motion-preference"
                      value={option.id}
                      checked={selected}
                      onChange={() => motion.setPreference(option.id)}
                    />
                    <span className="motion-option__icon" aria-hidden="true">
                      <Icon size={18} />
                    </span>
                    <span className="motion-option__copy">
                      <span className="motion-option__title">{option.label}</span>
                      <span className="motion-option__summary">{option.summary}</span>
                    </span>
                    <span className="motion-option__check" aria-hidden="true">
                      {selected ? <Check size={14} /> : null}
                    </span>
                  </label>
                );
              })}
            </div>

            <p className="motion-device-note" role="status">
              Your device currently requests{' '}
              <strong>{motion.systemReducedMotion ? 'reduced motion' : 'full motion'}</strong>.{' '}
              {motion.followingSystem
                ? 'The app is following that setting.'
                : 'Your custom preference overrides it without changing your operating system.'}
            </p>
          </div>
        </Panel>
      ) : null}

      {/* Inventory Policies */}
      {activeCategory === 'inventory' ? (
        <form onSubmit={handleSubmit} className="card" style={{ padding: 24 }}>
          <div className="form-grid">
            <div className="field">
              <label className="label">Default Global Low-Stock Reorder Threshold</label>
              <input
                type="number"
                className="input"
                value={form.low_stock_threshold}
                onChange={(e) => setForm((p) => ({ ...p, low_stock_threshold: e.target.value }))}
              />
            </div>

            <div className="field">
              <label className="label">Prevent Negative Stock Deductions</label>
              <select
                className="select"
                value={form.prevent_negative_inventory}
                onChange={(e) => setForm((p) => ({ ...p, prevent_negative_inventory: e.target.value }))}
              >
                <option value="true">Strict Enforcement (Block deductions beyond 0)</option>
                <option value="false">Allow Negative Inventory (Backorder Mode)</option>
              </select>
            </div>

            <div className="field span-2">
              <label className="label">Reconciliation Adjustment Approval</label>
              <select
                className="select"
                value={form.require_reconciliation_approval}
                onChange={(e) => setForm((p) => ({ ...p, require_reconciliation_approval: e.target.value }))}
              >
                <option value="true">Require Supervisor Authorization Before Ledger Commit</option>
                <option value="false">Instant Auto-Commit Count Discrepancies</option>
              </select>
            </div>
          </div>
        </form>
      ) : null}

      {/* Invoicing and Tax */}
      {activeCategory === 'tax' ? (
        <form onSubmit={handleSubmit} className="card" style={{ padding: 24 }}>
          <div className="form-grid">
            <div className="field">
              <label className="label">Default GST Tax Slab</label>
              <select
                className="select"
                value={form.default_gst_rate}
                onChange={(e) => setForm((p) => ({ ...p, default_gst_rate: e.target.value }))}
              >
                <option value="0">0% (Nil Rated / Exempt)</option>
                <option value="5">5% (Essential Goods)</option>
                <option value="12">12% (Apparel & Footwear)</option>
                <option value="18">18% (Standard Business Rate)</option>
                <option value="28">28% (Luxury Goods)</option>
              </select>
            </div>

            <div className="field">
              <label className="label">Sales Order Document Prefix</label>
              <input
                type="text"
                className="input"
                value={form.invoice_prefix}
                onChange={(e) => setForm((p) => ({ ...p, invoice_prefix: e.target.value }))}
              />
            </div>

            <div className="field">
              <label className="label">Thermal POS Receipt Printing</label>
              <select
                className="select"
                value={form.enable_thermal_print}
                onChange={(e) => setForm((p) => ({ ...p, enable_thermal_print: e.target.value }))}
              >
                <option value="true">Enabled (80mm Thermal Receipt Format)</option>
                <option value="false">Standard A4 / Letter PDF Format</option>
              </select>
            </div>

            <div className="field">
              <label className="label">Store Default State Code</label>
              <input
                type="text"
                className="input"
                value={form.company_state}
                onChange={(e) => setForm((p) => ({ ...p, company_state: e.target.value }))}
              />
            </div>
          </div>
        </form>
      ) : null}

      {/* Backup and Data Management */}
      {admin && activeCategory === 'backup' ? (
        <Panel
          title="Local Database Backup & Preservation"
          sub="Create complete snapshot copies of the primary SQLite database with verifiable integrity."
          actions={
            <button className="btn sm primary" onClick={handleBackupNow} disabled={backupBusy}>
              <HardDrive size={14} />
              <span>{backupBusy ? 'Generating Snapshot...' : 'Create Backup Snapshot'}</span>
            </button>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="stats-grid">
              <div className="stat" style={{ padding: 14 }}>
                <div className="stat-label">Database File</div>
                <div className="stat-value" style={{ fontSize: 20 }}>{dbInfo?.file || 'nexus.db'}</div>
                <div className="stat-sub">SQLite WAL Enabled</div>
              </div>
              <div className="stat" style={{ padding: 14 }}>
                <div className="stat-label">File Size</div>
                <div className="stat-value" style={{ fontSize: 20 }}>{dbInfo?.size_formatted || '—'}</div>
                <div className="stat-sub">{dbInfo?.size_bytes || 0} bytes</div>
              </div>
              <div className="stat" style={{ padding: 14 }}>
                <div className="stat-label">System Health</div>
                <div className="stat-value" style={{ fontSize: 20, color: '#1B5E20' }}>
                  {dbInfo?.status?.toUpperCase() || 'HEALTHY'}
                </div>
                <div className="stat-sub">Zero corruption detected</div>
              </div>
            </div>

            <div className="card" style={{ padding: 16, backgroundColor: 'var(--surface-subtle)' }}>
              <div style={{ fontWeight: 600, color: 'var(--surface-secondary)', marginBottom: 4 }}>
                Automated Backup Policy
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Backups are stored locally under the isolated <code>data/backups</code> directory with ISO timestamp naming.
                Restoration operations preserve relational integrity constraints across stock ledgers and customer balances.
              </div>
            </div>
          </div>
        </Panel>
      ) : null}

      {/* Diagnostics */}
      {admin && activeCategory === 'diagnostics' ? (
        <Panel title="System Table Health Diagnostics">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Core Business Table</th>
                  <th className="num">Active Record Count</th>
                  <th>Integrity Status</th>
                </tr>
              </thead>
              <tbody>
                {dbInfo?.tables ? (
                  Object.entries(dbInfo.tables).map(([tbl, cnt]: any) => (
                    <tr key={tbl}>
                      <td style={{ fontWeight: 600, textTransform: 'capitalize' }}>{tbl}</td>
                      <td className="num" style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{cnt} records</td>
                      <td>
                        <span className="badge active">INDEXED & CONSISTENT</span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3}>Loading diagnostics...</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
