import { NavLink, useLocation } from 'react-router-dom';
import { findNavModule } from './navigation';

/** Horizontal section switcher for the active primary module. */
export default function ModuleTabs() {
  const { pathname } = useLocation();
  const module = findNavModule(pathname);

  if (!module || module.items.length < 2) return null;

  return (
    <div className="module-nav">
      <span className="module-nav__label">{module.label}</span>
      <nav className="module-tabs" aria-label={`${module.label} sections`}>
        {module.items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `module-tab ${isActive ? 'active' : ''}`}
            >
              <Icon size={13} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
