import type { Role } from '@prisma/client';

export const PERMISSIONS = [
  'events.read',
  'events.write',
  'venues.read',
  'venues.write',
  'bookings.read',
  'bookings.write',
  'clients.read',
  'clients.write',
  'vendors.read',
  'vendors.write',
  'catalog.read',
  'catalog.write',
  'tasks.read',
  'tasks.write',
  'operations.read',
  'operations.write',
  'finance.read',
  'finance.write',
  'documents.read',
  'documents.write',
  'reports.read',
  'settings.read',
  'settings.write',
  'team.read',
  'team.write',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const READ_ALL: Permission[] = [
  'events.read',
  'venues.read',
  'bookings.read',
  'clients.read',
  'vendors.read',
  'catalog.read',
  'tasks.read',
  'operations.read',
  'documents.read',
  'reports.read',
  'team.read',
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  OWNER: [...PERMISSIONS],
  ADMIN: [...PERMISSIONS],
  EVENT_MANAGER: [
    ...READ_ALL,
    'events.write',
    'bookings.write',
    'clients.write',
    'vendors.write',
    'catalog.write',
    'tasks.write',
    'operations.write',
    'documents.write',
    'settings.read',
    'finance.read',
  ],
  VENUE_MANAGER: [
    ...READ_ALL,
    'venues.write',
    'bookings.write',
    'tasks.write',
    'operations.write',
    'documents.write',
    'settings.read',
  ],
  FINANCE_MANAGER: [
    ...READ_ALL,
    'finance.write',
    'bookings.write',
    'clients.write',
    'vendors.write',
    'documents.write',
    'settings.read',
  ],
  OPERATIONS_STAFF: [
    'events.read',
    'venues.read',
    'bookings.read',
    'tasks.read',
    'tasks.write',
    'operations.read',
    'operations.write',
    'documents.read',
    'documents.write',
    'team.read',
    'catalog.read',
    'vendors.read',
    'settings.read',
  ],
  VIEWER: READ_ALL,
};

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Organization Owner',
  ADMIN: 'Administrator',
  EVENT_MANAGER: 'Event Manager',
  VENUE_MANAGER: 'Venue Manager',
  FINANCE_MANAGER: 'Finance Manager',
  OPERATIONS_STAFF: 'Operations Staff',
  VIEWER: 'Viewer',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  OWNER: 'Full control of the organization, billing, team and all modules.',
  ADMIN: 'Manages day-to-day operations, team members and settings.',
  EVENT_MANAGER: 'Plans events, bookings, clients and vendor coordination.',
  VENUE_MANAGER: 'Owns venue availability, maintenance and venue bookings.',
  FINANCE_MANAGER: 'Handles payments, expenses, invoices and financial reporting.',
  OPERATIONS_STAFF: 'Executes event preparation, tasks and on-site operations.',
  VIEWER: 'Read-only access across the organization.',
};
