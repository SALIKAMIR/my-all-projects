import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import {
  Search,
  Command,
  ArrowRight,
  Boxes,
  Users,
  LayoutDashboard,
  Building2,
  Settings,
  ShieldCheck,
  FolderKanban,
  BookOpen,
  LifeBuoy,
  Lightbulb,
  FileCheck,
  Calendar,
  Compass,
  Sliders,
  Network,
  Zap,
} from 'lucide-react';

interface CommandItem {
  id: string;
  title: string;
  subtitle: string;
  category: 'Navigation' | 'Records' | 'Actions';
  icon: any;
  action: () => void;
}

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CommandItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  // Static navigation commands
  const defaultCommands: CommandItem[] = [
    { id: 'nav-dashboard', title: 'Executive Dashboard', subtitle: 'Business performance & financial overview', category: 'Navigation', icon: LayoutDashboard, action: () => navigate('/') },
    { id: 'nav-inventory', title: 'Product Catalog & Master SKUs', subtitle: 'Central item master and valuations', category: 'Navigation', icon: Boxes, action: () => navigate('/inventory') },
    { id: 'nav-workspace', title: 'Workspace & Collaboration', subtitle: 'Team channels, announcements, task boards', category: 'Navigation', icon: Users, action: () => navigate('/workspace') },
    { id: 'nav-projects', title: 'Projects & Strategic Initiatives', subtitle: 'Milestones, Gantt roadmaps, budgets', category: 'Navigation', icon: FolderKanban, action: () => navigate('/projects') },
    { id: 'nav-knowledge', title: 'Knowledge & SOP Centre', subtitle: 'Standard operating procedures and compliance guides', category: 'Navigation', icon: BookOpen, action: () => navigate('/knowledge') },
    { id: 'nav-servicedesk', title: 'Service Desk & Support', subtitle: 'Ticket tracking, SLA escalation, hardware issues', category: 'Navigation', icon: LifeBuoy, action: () => navigate('/servicedesk') },
    { id: 'nav-innovation', title: 'Product & Innovation Lab', subtitle: 'Idea pipelines, feasibility scores, prototypes', category: 'Navigation', icon: Lightbulb, action: () => navigate('/innovation') },
    { id: 'nav-contracts', title: 'Contracts & Commitments', subtitle: 'Vendor SLAs, renewal dates, obligations', category: 'Navigation', icon: FileCheck, action: () => navigate('/contracts') },
    { id: 'nav-calendar', title: 'Business Calendar & Events', subtitle: 'Audit dates, delivery schedules, milestones', category: 'Navigation', icon: Calendar, action: () => navigate('/calendar') },
    { id: 'nav-market', title: 'Market & Research Observatory', subtitle: 'Competitor pricing benchmarks and insights', category: 'Navigation', icon: Compass, action: () => navigate('/market') },
    { id: 'nav-simulation', title: 'Scenario & Simulation Studio', subtitle: 'Isolated what-if stress-test models', category: 'Navigation', icon: Sliders, action: () => navigate('/simulation') },
    { id: 'nav-integrations', title: 'Integration & Data Exchange Hub', subtitle: 'ERP connectors, webhooks, carrier APIs', category: 'Navigation', icon: Network, action: () => navigate('/integrations') },
    { id: 'nav-automation', title: 'Deterministic Automation Engine', subtitle: 'Trigger-action rules, webhooks, audit events', category: 'Navigation', icon: Zap, action: () => navigate('/automation') },
    { id: 'nav-org', title: 'Company Organization & Governance', subtitle: 'Corporate profile and ownership ledger', category: 'Navigation', icon: Building2, action: () => navigate('/organization') },
    { id: 'nav-settings', title: 'System Settings & Database', subtitle: 'Diagnostics, backups, encryption status', category: 'Navigation', icon: Settings, action: () => navigate('/settings') },
  ];

  // Global keydown listener for Ctrl+K / Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Focus input when opened
  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  // Query filtering + dynamic ecosystem search
  useEffect(() => {
    if (!query.trim()) {
      setResults(defaultCommands);
      return;
    }

    const qLower = query.toLowerCase();
    const filteredNav = defaultCommands.filter(
      (c) => c.title.toLowerCase().includes(qLower) || c.subtitle.toLowerCase().includes(qLower)
    );

    let isMounted = true;
    api.globalSearch(query).then((res) => {
      if (!isMounted) return;
      const recordMatches: CommandItem[] = (res.results || []).map((r) => ({
        id: `rec-${r.app}-${r.id}`,
        title: r.name,
        subtitle: `${r.type} · ${r.sku || r.phone || r.code || ''}`,
        category: 'Records',
        icon: Boxes,
        action: () => {
          if (r.type === 'Product') navigate('/inventory');
          else if (r.type === 'Customer') navigate('/customers');
          else if (r.type === 'Purchase Order') navigate('/purchases');
          else navigate('/');
        },
      }));
      setResults([...filteredNav, ...recordMatches]);
    }).catch(() => {
      if (isMounted) setResults(filteredNav);
    });

    return () => {
      isMounted = false;
    };
  }, [query]);

  const handleSelect = (item: CommandItem) => {
    item.action();
    setOpen(false);
  };

  const handleListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + results.length) % Math.max(1, results.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[selectedIndex]) {
        handleSelect(results[selectedIndex]);
      }
    }
  };

  if (!open) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'var(--scrim)',
        backdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '12vh',
      }}
      onClick={() => setOpen(false)}
    >
      <div
        className="card command-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        style={{
          width: '100%',
          maxWidth: 620,
          background: 'var(--surface-card)',
          borderRadius: 12,
          boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
          border: '1px solid var(--surface-border-strong)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleListKeyDown}
      >
        {/* Search Input Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '16px 20px',
            borderBottom: '1px solid var(--surface-border)',
          }}
        >
          <Search size={18} style={{ color: 'var(--accent-amber)' }} />
          <input
            ref={inputRef}
            type="text"
            className="input"
            style={{ border: 'none', background: 'transparent', outline: 'none', fontSize: 15, padding: 0, width: '100%' }}
            placeholder="Search commands, modules, SKUs, projects, or SOPs..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
          />
          <kbd
            style={{
              padding: '2px 6px',
              fontSize: 10,
              fontFamily: 'var(--font-mono)',
              background: 'var(--surface-subtle)',
              border: '1px solid var(--surface-border)',
              borderRadius: 4,
              color: 'var(--text-muted)',
            }}
          >
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div style={{ maxHeight: 380, overflowY: 'auto', padding: 8 }}>
          {results.length ? (
            results.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    background: isSelected ? 'var(--surface-hover)' : 'transparent',
                    borderLeft: isSelected ? '3px solid var(--accent-amber)' : '3px solid transparent',
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => handleSelect(item)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        padding: 6,
                        borderRadius: 6,
                        background: isSelected ? 'var(--accent-amber)' : 'var(--surface-subtle)',
                        color: isSelected ? '#FFFFFF' : 'var(--surface-secondary)',
                      }}
                    >
                      <Icon size={16} />
                    </div>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--surface-secondary)' }}>{item.title}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.subtitle}</div>
                    </div>
                  </div>
                  <span style={{ fontSize: 10, textTransform: 'uppercase', color: 'var(--text-subtle)', fontFamily: 'var(--font-mono)' }}>
                    {item.category}
                  </span>
                </div>
              );
            })
          ) : (
            <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)', fontSize: 13 }}>
              No matches found for "{query}"
            </div>
          )}
        </div>

        {/* Footer shortcuts */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '10px 18px',
            background: 'var(--bg-primary)',
            borderTop: '1px solid var(--surface-border)',
            fontSize: 11,
            color: 'var(--text-muted)',
          }}
        >
          <span>Use <kbd>↑</kbd> <kbd>↓</kbd> to navigate, <kbd>↵</kbd> to select</span>
          <span style={{ fontFamily: 'var(--font-mono)' }}>ESSENZIAT COMMAND PALETTE</span>
        </div>
      </div>
    </div>
  );
}
