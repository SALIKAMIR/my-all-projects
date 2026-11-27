import { useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { NAVIGATION_GROUPS } from './navigation';

/**
 * Floating glass navigation rail.
 * Collapsed it is a 72px icon rail; expanded it floats over the workspace
 * without shifting it. Pin with the chevron, or hover to peek.
 */
export default function FloatingSidebar() {
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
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
            <span className="brand-tag">AURORA GLASS</span>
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

        <nav className="rail-nav" aria-label="Modules">
          {NAVIGATION_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="rail-section" aria-hidden="true">
                {group.title}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) => `rail-link ${isActive ? 'active' : ''}`}
                    aria-label={item.label}
                    onMouseEnter={(event) => {
                      if (expanded) return;
                      const rect = event.currentTarget.getBoundingClientRect();
                      setTip({ label: item.label, top: rect.top + rect.height / 2 });
                    }}
                    onMouseLeave={clearTip}
                    onFocus={(event) => {
                      if (expanded) return;
                      const rect = event.currentTarget.getBoundingClientRect();
                      setTip({ label: item.label, top: rect.top + rect.height / 2 });
                    }}
                    onBlur={clearTip}
                  >
                    <Icon aria-hidden="true" />
                    <span className="rail-label">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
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
