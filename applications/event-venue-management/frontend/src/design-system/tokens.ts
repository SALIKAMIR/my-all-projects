/** Chart + motion tokens shared by every screen so graphs feel like one product. */
export const chartPalette = ['#171614', '#6d6961', '#a9a296', '#cdc6ba', '#e6e1d8'];

export const chartAxis = {
  stroke: '#9a958b',
  fontSize: 11,
  tickLine: false,
  axisLine: false,
} as const;

export const chartGrid = { stroke: '#ece8e1', strokeDasharray: '2 6', vertical: false } as const;

export const tooltipStyle = {
  background: '#171614',
  border: 'none',
  borderRadius: 10,
  color: '#f7f5f1',
  fontSize: 12,
  padding: '8px 10px',
  boxShadow: '0 18px 40px -24px rgba(23,22,20,0.5)',
} as const;

export const pageMotion = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] as const },
};

export const stagger = {
  animate: { transition: { staggerChildren: 0.045, delayChildren: 0.02 } },
};

export const riseItem = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] as const } },
};

export const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Dashboard', icon: 'dashboard' },
      { to: '/calendar', label: 'Calendar', icon: 'calendar' },
    ],
  },
  {
    label: 'Manage',
    items: [
      { to: '/events', label: 'Events', icon: 'events' },
      { to: '/venues', label: 'Venues', icon: 'venues' },
      { to: '/bookings', label: 'Bookings', icon: 'bookings' },
    ],
  },
  {
    label: 'Relations',
    items: [
      { to: '/clients', label: 'Clients', icon: 'clients' },
      { to: '/vendors', label: 'Vendors', icon: 'vendors' },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { to: '/services', label: 'Services & packages', icon: 'catalogue' },
      { to: '/operations', label: 'Event operations', icon: 'operations' },
      { to: '/tasks', label: 'Tasks', icon: 'tasks' },
      { to: '/team', label: 'Team', icon: 'team' },
    ],
  },
  {
    label: 'Finance',
    items: [
      { to: '/finance', label: 'Finance', icon: 'finance' },
      { to: '/reports', label: 'Reports', icon: 'reports' },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/documents', label: 'Documents', icon: 'documents' },
      { to: '/settings', label: 'Settings', icon: 'settings' },
    ],
  },
] as const;
