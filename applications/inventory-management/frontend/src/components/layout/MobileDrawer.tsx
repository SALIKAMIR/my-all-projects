import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { NAV_MODULES, findNavModule } from './navigation';

/** Mobile navigation drawer with Escape-to-close, focus containment and focus restore. */
export default function MobileDrawer({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const { pathname } = useLocation();
  const activeModule = findNavModule(pathname);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !drawerRef.current) return;
      const focusable = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
      ).filter((node) => node.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div className="mobile-scrim" role="presentation" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <nav
        ref={drawerRef}
        className="mobile-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
      >
        <div className="drawer-head">
          <div className="row">
            <div className="rail-mark" aria-hidden="true">
              E
            </div>
            <div>
              <div className="brand-name">ESSENZIAT</div>
              <div className="brand-tag">RETAIL INTELLIGENCE</div>
            </div>
          </div>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Close navigation menu">
            <X size={17} />
          </button>
        </div>

        <div className="drawer-section">Modules</div>
        {NAV_MODULES.map((module) => {
          const Icon = module.icon;
          const isActive = activeModule?.id === module.id;
          return (
            <NavLink
              key={module.id}
              to={module.to}
              end={module.to === '/'}
              className={`rail-link ${isActive ? 'active' : ''}`}
              onClick={onClose}
            >
              <Icon aria-hidden="true" />
              <span className="rail-label">{module.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
