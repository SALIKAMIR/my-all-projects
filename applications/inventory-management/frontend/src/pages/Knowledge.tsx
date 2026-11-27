import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState, Badge } from '../components/ui';
import {
  BookOpen,
  Search,
  Plus,
  FileText,
  Tag,
  ShieldCheck,
  CheckCircle,
  ExternalLink,
} from 'lucide-react';
import type { KnowledgeArticle } from '../types';
import { dateTime } from '../lib/format';

export default function Knowledge() {
  const toast = useToast();
  const [category, setCategory] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const { data, refresh } = useApi(() => api.knowledgeArticles(category, searchTerm), [category, searchTerm]);
  const articles = data?.items || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [detailArticle, setDetailArticle] = useState<KnowledgeArticle | null>(null);

  const [form, setForm] = useState({
    title: '',
    category: 'SOP' as const,
    department: 'Operations',
    content: '',
    author: 'Quality Team',
    tags: '',
    version: '1.0',
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.content) return;
    try {
      await api.createKnowledgeArticle(form);
      toast.show('Article / SOP published to organization library', 'emerald');
      setModalOpen(false);
      setForm({ title: '', category: 'SOP', department: 'Operations', content: '', author: 'Quality Team', tags: '', version: '1.0' });
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to publish', 'rose');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Knowledge & SOP Centre</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Central repository of Standard Operating Procedures, regulatory compliance policies, and operational playbooks.
          </p>
        </div>
        <div className="toolbar">
          <button className="btn sm primary" onClick={() => setModalOpen(true)}>
            <Plus size={14} />
            <span>Publish Article / SOP</span>
          </button>
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="card" style={{ padding: '14px 18px', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="search" style={{ flex: 1, minWidth: 220 }}>
          <Search size={15} />
          <input
            type="text"
            className="input"
            placeholder="Search procedures, guidelines, keywords..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <select
          className="select"
          style={{ width: 180 }}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All Classifications</option>
          <option value="SOP">Standard Operating Procedure (SOP)</option>
          <option value="Policy">Governance Policy</option>
          <option value="Guide">Department Guide</option>
          <option value="Specification">Technical Specification</option>
        </select>
      </div>

      {/* Articles Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        {articles.length ? (
          articles.map((art) => (
            <div
              key={art.id}
              className="card"
              style={{
                padding: 18,
                border: '1px solid var(--surface-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                cursor: 'pointer',
              }}
              onClick={() => setDetailArticle(art)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <span className="badge active">{art.category}</span>
                <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-subtle)' }}>v{art.version}</span>
              </div>

              <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--surface-secondary)', lineHeight: 1.3 }}>{art.title}</h3>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {art.content}
              </p>

              <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid var(--surface-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-subtle)' }}>
                <span>Dept: {art.department}</span>
                <span>By {art.author}</span>
              </div>
            </div>
          ))
        ) : (
          <EmptyState title="No documents found" sub="Publish standard operational policies to institutionalize knowledge." />
        )}
      </div>

      {/* Read Article Modal */}
      <Modal open={detailArticle !== null} onClose={() => setDetailArticle(null)} title={detailArticle?.title || ''}>
        {detailArticle ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="badge active">{detailArticle.category}</span>
              <span className="badge">{detailArticle.department}</span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Version {detailArticle.version} · Published {dateTime(detailArticle.created_at)}</span>
            </div>
            <div style={{ padding: 16, background: 'var(--surface-subtle)', borderRadius: 8, fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
              {detailArticle.content}
            </div>
            {detailArticle.tags ? (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                <Tag size={12} />
                <span>Tags: {detailArticle.tags}</span>
              </div>
            ) : null}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn primary sm" onClick={() => setDetailArticle(null)}>Close Document</button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* New Article Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Author Standard Operating Procedure / Document">
        <form onSubmit={handleCreate} className="form-grid">
          <div className="field span-2">
            <label className="label">Title / Document Name *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. Inward Dispatch Quality Inspection Standard"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Classification</label>
            <select
              className="select"
              value={form.category}
              onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value as any }))}
            >
              <option value="SOP">Standard Operating Procedure</option>
              <option value="Policy">Regulatory / Quality Policy</option>
              <option value="Guide">Operational Guide</option>
              <option value="Specification">Technical Specification</option>
            </select>
          </div>
          <div className="field">
            <label className="label">Department</label>
            <input
              type="text"
              className="input"
              value={form.department}
              onChange={(e) => setForm((prev) => ({ ...prev, department: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Author / Responsible Lead</label>
            <input
              type="text"
              className="input"
              value={form.author}
              onChange={(e) => setForm((prev) => ({ ...prev, author: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Version Tag</label>
            <input
              type="text"
              className="input"
              value={form.version}
              onChange={(e) => setForm((prev) => ({ ...prev, version: e.target.value }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Detailed Content & Procedures *</label>
            <textarea
              className="textarea"
              rows={6}
              required
              placeholder="Enumerate step-by-step procedures, acceptance criteria, escalation steps..."
              value={form.content}
              onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn primary">Publish Article</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
