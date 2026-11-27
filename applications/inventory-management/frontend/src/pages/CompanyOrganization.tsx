import { useState, useEffect } from 'react';
import {
  Building2,
  CheckCircle2,
  FileText,
  Globe,
  MapPin,
  Plus,
  Save,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState } from '../components/ui';
import type { CompanyProfile, CompanyOwner } from '../types';

export default function CompanyOrganization() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'profile' | 'structure' | 'owners'>('profile');

  const { data, loading, refresh } = useApi(api.companyProfile, []);
  const [profileForm, setProfileForm] = useState<CompanyProfile>({
    legal_name: '',
    trading_name: '',
    brand_name: '',
    description: '',
    business_category: '',
    industry: '',
    business_type: '',
    gstin: '',
    pan: '',
    cin: '',
    udyam: '',
    registered_address: '',
    operating_address: '',
    country: 'India',
    state: '',
    city: '',
    postal_code: '',
    contact_number: '',
    business_email: '',
    website: '',
    currency: 'INR',
    financial_year: 'Apr - Mar',
  });

  const [ownerModal, setOwnerModal] = useState(false);
  const [ownerForm, setOwnerForm] = useState({
    full_name: '',
    designation: 'Director',
    ownership_pct: 50,
    email: '',
    phone: '',
    responsibilities: '',
  });

  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (data?.profile) {
      setProfileForm((prev) => ({ ...prev, ...data.profile }));
    }
  }, [data]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await api.updateCompanyProfile(profileForm);
      toast.show('Company organization profile updated.', 'emerald');
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to update profile', 'rose');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerForm.full_name.trim()) return;
    setIsSaving(true);
    try {
      await api.createCompanyOwner(ownerForm);
      toast.show('Key executive / corporate officer added.', 'emerald');
      setOwnerModal(false);
      setOwnerForm({ full_name: '', designation: 'Director', ownership_pct: 50, email: '', phone: '', responsibilities: '' });
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to add officer', 'rose');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteOwner = async (id: number) => {
    try {
      await api.deleteCompanyOwner(id);
      toast.show('Executive record removed.', 'emerald');
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Delete failed', 'rose');
    }
  };

  const owners = data?.owners || [];

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Company & Organization Architecture</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Legal entity definitions, corporate hierarchy, regional tax preferences, and organizational ownership.
          </p>
        </div>

        <div className="toolbar">
          <button className="btn sm primary" onClick={handleSaveProfile} disabled={isSaving}>
            <Save size={14} />
            <span>{isSaving ? 'Saving...' : 'Save Organization Profile'}</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button
          className={`tab ${activeTab === 'profile' ? 'active' : ''}`}
          onClick={() => setActiveTab('profile')}
        >
          Legal Entity & Registration
        </button>
        <button
          className={`tab ${activeTab === 'structure' ? 'active' : ''}`}
          onClick={() => setActiveTab('structure')}
        >
          Operational Hierarchy
        </button>
        <button
          className={`tab ${activeTab === 'owners' ? 'active' : ''}`}
          onClick={() => setActiveTab('owners')}
        >
          Directors & Corporate Officers ({owners.length})
        </button>
      </div>

      {/* Tab 1: Legal Entity Form */}
      {activeTab === 'profile' ? (
        <form onSubmit={handleSaveProfile} className="card" style={{ padding: 24 }}>
          <div className="form-grid">
            <div className="field span-2">
              <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--surface-secondary)', borderBottom: '1px solid var(--surface-border)', paddingBottom: 8, marginBottom: 8 }}>
                Corporate Identity
              </h3>
            </div>

            <div className="field">
              <label className="label">Legal Registered Entity Name *</label>
              <input
                type="text"
                required
                className="input"
                value={profileForm.legal_name}
                onChange={(e) => setProfileForm((p) => ({ ...p, legal_name: e.target.value }))}
              />
            </div>

            <div className="field">
              <label className="label">Brand & Trading Name</label>
              <input
                type="text"
                className="input"
                value={profileForm.brand_name}
                onChange={(e) => setProfileForm((p) => ({ ...p, brand_name: e.target.value }))}
              />
            </div>

            <div className="field">
              <label className="label">GSTIN Identification</label>
              <input
                type="text"
                className="input"
                value={profileForm.gstin || ''}
                onChange={(e) => setProfileForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))}
              />
            </div>

            <div className="field">
              <label className="label">Permanent Account Number (PAN)</label>
              <input
                type="text"
                className="input"
                value={profileForm.pan || ''}
                onChange={(e) => setProfileForm((p) => ({ ...p, pan: e.target.value.toUpperCase() }))}
              />
            </div>

            <div className="field">
              <label className="label">Corporate Identity Number (CIN)</label>
              <input
                type="text"
                className="input"
                value={profileForm.cin || ''}
                onChange={(e) => setProfileForm((p) => ({ ...p, cin: e.target.value.toUpperCase() }))}
              />
            </div>

            <div className="field">
              <label className="label">MSME / Udyam Reg. Number</label>
              <input
                type="text"
                className="input"
                value={profileForm.udyam || ''}
                onChange={(e) => setProfileForm((p) => ({ ...p, udyam: e.target.value.toUpperCase() }))}
              />
            </div>

            <div className="field span-2" style={{ marginTop: 12 }}>
              <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--surface-secondary)', borderBottom: '1px solid var(--surface-border)', paddingBottom: 8, marginBottom: 8 }}>
                Operating & Regional Localization
              </h3>
            </div>

            <div className="field">
              <label className="label">Operating Currency</label>
              <select
                className="select"
                value={profileForm.currency || 'INR'}
                onChange={(e) => setProfileForm((p) => ({ ...p, currency: e.target.value }))}
              >
                <option value="INR">INR (₹ - Indian Rupee)</option>
                <option value="USD">USD ($ - US Dollar)</option>
                <option value="EUR">EUR (€ - Euro)</option>
                <option value="GBP">GBP (£ - British Pound)</option>
              </select>
            </div>

            <div className="field">
              <label className="label">Fiscal Year Accounting Cycle</label>
              <input
                type="text"
                className="input"
                value={profileForm.financial_year || 'April - March'}
                onChange={(e) => setProfileForm((p) => ({ ...p, financial_year: e.target.value }))}
              />
            </div>

            <div className="field span-2">
              <label className="label">Registered Corporate Address</label>
              <input
                type="text"
                className="input"
                value={profileForm.registered_address || ''}
                onChange={(e) => setProfileForm((p) => ({ ...p, registered_address: e.target.value }))}
              />
            </div>

            <div className="field">
              <label className="label">City & State</label>
              <input
                type="text"
                className="input"
                value={`${profileForm.city || ''}${profileForm.city && profileForm.state ? ', ' : ''}${profileForm.state || ''}`}
                onChange={(e) => {
                  const parts = e.target.value.split(',');
                  setProfileForm((p) => ({ ...p, city: parts[0]?.trim() || '', state: parts[1]?.trim() || '' }));
                }}
              />
            </div>

            <div className="field">
              <label className="label">Official Business Email</label>
              <input
                type="email"
                className="input"
                value={profileForm.business_email || ''}
                onChange={(e) => setProfileForm((p) => ({ ...p, business_email: e.target.value }))}
              />
            </div>
          </div>
        </form>
      ) : null}

      {/* Tab 2: Operational Hierarchy Structure */}
      {activeTab === 'structure' ? (
        <Panel title="Enterprise Organization Chart & Mapping">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card" style={{ padding: 20, borderLeft: '4px solid var(--surface-secondary)' }}>
              <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--surface-secondary)' }}>
                {profileForm.legal_name || 'ESSENZIAT Headquarters'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Legal Entity Core · Corporate Tax ID: {profileForm.gstin || 'Unconfigured'}
              </div>

              <div style={{ marginTop: 16, paddingLeft: 24, borderLeft: '2px dashed var(--surface-border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontWeight: 600, color: 'var(--surface-secondary)' }}>Central Warehousing & Fulfillment</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Manages multi-facility stock allocation, inter-store transfers, and cycle counts.</div>
                </div>

                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontWeight: 600, color: 'var(--surface-secondary)' }}>Point of Sale & Retail Outlets</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Executes sales orders, customer invoice billing, and customer accounts receivable.</div>
                </div>

                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontWeight: 600, color: 'var(--surface-secondary)' }}>Supply Chain & Procurement</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Manages supplier directories, purchase orders, receiving docks, and vendor reconciliation.</div>
                </div>
              </div>
            </div>
          </div>
        </Panel>
      ) : null}

      {/* Tab 3: Directors & Officers */}
      {activeTab === 'owners' ? (
        <Panel
          title="Directors & Key Executive Officers"
          sub="Authorized corporate signatories and enterprise stakeholders."
          actions={
            <button className="btn sm primary" onClick={() => setOwnerModal(true)}>
              <Plus size={14} />
              <span>Add Corporate Officer</span>
            </button>
          }
          flush
        >
          {owners.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Executive Name</th>
                    <th>Designation</th>
                    <th>Equity Stake</th>
                    <th>Contact</th>
                    <th>Key Responsibilities</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {owners.map((o) => (
                    <tr key={o.id}>
                      <td style={{ fontWeight: 600 }}>{o.full_name}</td>
                      <td>
                        <span className="badge active">{o.designation}</span>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{o.ownership_pct}%</td>
                      <td>
                        <div style={{ fontSize: 12 }}>{o.phone || '—'}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{o.email || '—'}</div>
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{o.responsibilities || 'Executive oversight'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="btn sm icon danger" onClick={() => handleDeleteOwner(o.id)}>
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No Directors Registered"
              sub="Record corporate officers and authorized signatories for corporate compliance."
              action={
                <button className="btn sm primary" onClick={() => setOwnerModal(true)}>
                  <Plus size={13} />
                  <span>Add Director</span>
                </button>
              }
            />
          )}
        </Panel>
      ) : null}

      {/* Add Officer Modal */}
      <Modal
        open={ownerModal}
        onClose={() => setOwnerModal(false)}
        title="Register Corporate Officer"
        sub="Add an executive director or managing partner."
        size="sm"
        footer={
          <>
            <button className="btn" onClick={() => setOwnerModal(false)} disabled={isSaving}>
              Cancel
            </button>
            <button className="btn primary" onClick={handleAddOwner} disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Add Officer'}
            </button>
          </>
        }
      >
        <form onSubmit={handleAddOwner} className="form-grid">
          <div className="field span-2">
            <label className="label">Full Legal Name *</label>
            <input
              type="text"
              required
              className="input"
              value={ownerForm.full_name}
              onChange={(e) => setOwnerForm((p) => ({ ...p, full_name: e.target.value }))}
            />
          </div>

          <div className="field">
            <label className="label">Designation</label>
            <input
              type="text"
              className="input"
              value={ownerForm.designation}
              onChange={(e) => setOwnerForm((p) => ({ ...p, designation: e.target.value }))}
            />
          </div>

          <div className="field">
            <label className="label">Ownership (%)</label>
            <input
              type="number"
              className="input"
              value={ownerForm.ownership_pct}
              onChange={(e) => setOwnerForm((p) => ({ ...p, ownership_pct: Number(e.target.value) }))}
            />
          </div>

          <div className="field span-2">
            <label className="label">Contact Email</label>
            <input
              type="email"
              className="input"
              value={ownerForm.email}
              onChange={(e) => setOwnerForm((p) => ({ ...p, email: e.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
