import { useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { NAV_MODULES, findNavModule } from './navigation';

/**
 * Floating glass navigation rail.
 * Eight primary modules only; their sub-pages live in the module switcher
 * directly above the workspace so the rail stays calm.
 */
export default function FloatingSidebar() {
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const { pathname } = useLocation();
  const activeModule = findNavModule(pathname);
  const expanded = pinned || hovered;

  const clearTip = () => setTip(null);

  return (
    <div className="sidebar-shell">
      <aside
        ref={asideRef}
        className={`sidebar-rail ${expanded ? 'is-expanded' : ''}`}
        aria-label="Primary navigation"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => {
          setHovered(false);
          clearTip();
        }}
      >
        <div className="rail-brand">
          <div className="rail-mark" aria-hidden="true">
            E
          </div>
          <div className="rail-wordmark">
            <span className="brand-name">ESSENZIAT</span>
            <span className="brand-tag">RETAIL INTELLIGENCE</span>
          </div>
          <button
            type="button"
            className="rail-collapse"
            aria-label={pinned ? 'Unpin navigation rail' : 'Pin navigation rail open'}
            aria-pressed={pinned}
            onClick={() => {
              setPinned((value) => !value);
              clearTip();
            }}
          >
            {pinned ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
          </button>
        </div>

        <div className="rail-context" aria-hidden="true">
          Workspace
        </div>

        <nav className="rail-nav" aria-label="Modules">
          {NAV_MODULES.map((module) => {
            const Icon = module.icon;
            const isActive = activeModule?.id === module.id;
            return (
              <NavLink
                key={module.id}
                to={module.to}
                end={module.to === '/'}
                className={`rail-link ${isActive ? 'active' : ''}`}
                aria-label={module.label}
                aria-current={isActive ? 'page' : undefined}
                onMouseEnter={(event) => {
                  if (expanded) return;
                  const rect = event.currentTarget.getBoundingClientRect();
                  setTip({ label: module.label, top: rect.top + rect.height / 2 });
                }}
                onMouseLeave={clearTip}
                onFocus={(event) => {
                  if (expanded) return;
                  const rect = event.currentTarget.getBoundingClientRect();
                  setTip({ label: module.label, top: rect.top + rect.height / 2 });
                }}
                onBlur={clearTip}
              >
                <Icon aria-hidden="true" />
                <span className="rail-label">{module.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="rail-foot">
          <div className="status-card">
            <div className="status-row">
              <span className="dot" aria-hidden="true" />
              <span className="status-text">System online</span>
            </div>
            <div className="status-row status-detail">SQLite · WAL</div>
          </div>
        </div>
      </aside>

      {tip && !expanded ? (
        <div className="rail-tooltip" role="tooltip" style={{ top: tip.top }}>
          {tip.label}
        </div>
      ) : null}
    </div>
  );
}
