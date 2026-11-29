import { Link } from 'react-router-dom';
import { Bell, KeyRound, LogOut, Menu, Search, ShoppingCart } from 'lucide-react';
import type { NavItem } from './navigation';
import type { UserAccount } from '../../types';

function clockLabel(now: Date) {
  return `${now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · ${now.toLocaleTimeString(
    'en-US',
    { hour12: false },
  )}`;
}

export default function Topbar({
  active,
  now,
  unread,
  user,
  onLogout,
  onOpenSecurity,
  onOpenMenu,
  menuOpen = false,
}: {
  active?: NavItem;
  now: Date;
  unread: number;
  user: UserAccount | null;
  onLogout: () => void;
  onOpenSecurity: () => void;
  onOpenMenu: () => void;
  menuOpen?: boolean;
}) {
  const openPalette = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="icon-btn mobile-menu-trigger"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
        >
          <Menu size={18} />
        </button>
        <div className="topbar-mark" aria-hidden="true">
          E
        </div>
        <div className="topbar-identity">
          <span className="page-kicker">{active?.kicker ?? 'ESSENZIAT OS'}</span>
          <h1 className="page-title">{active?.label ?? 'Enterprise Operations'}</h1>
        </div>
      </div>

      <div className="topbar-right">
        <button type="button" className="command-trigger" onClick={openPalette} aria-label="Search or open command palette">
          <Search size={14} aria-hidden="true" />
          <span>Search or jump to…</span>
          <kbd>Ctrl K</kbd>
        </button>

        <Link to="/pos" className="btn sm" title="Start a new sale" aria-label="Start a new sale">
          <ShoppingCart size={13} />
          <span>Quick sale</span>
        </Link>

        <Link to="/ecosystem" className="icon-btn" title="Activity centre and notifications" aria-label={`Activity centre, ${unread} unread`}>
          <Bell size={16} />
          {unread > 0 ? <span className="unread" aria-hidden="true" /> : null}
        </Link>

        <span className="clock" title="Local time">
          {clockLabel(now)}
        </span>
        <span className="live-pill" title="Connected to the local SQLite API">
          <span className="dot" aria-hidden="true" />
          <span>Live</span>
        </span>

        {user ? (
          <div className="topbar-user">
            <span className="topbar-user__avatar" aria-hidden="true">
              {user.full_name.slice(0, 1).toUpperCase()}
            </span>
            <span className="topbar-user__meta">
              <strong>{user.full_name}</strong>
              <small>{user.role}</small>
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={onOpenSecurity}
              title="Account security"
              aria-label={`Account security for ${user.full_name}`}
            >
              <KeyRound size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onLogout}
              title="Sign out"
              aria-label={`Sign out ${user.full_name}`}
            >
              <LogOut size={15} />
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
