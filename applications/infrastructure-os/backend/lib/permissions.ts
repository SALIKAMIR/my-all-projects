export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'approve'
  | 'export'
  | 'assign'
  | 'manage';

export interface PermissionDefinition {
  key: string;
  label: string;
  module: string;
  action: PermissionAction;
  category: string;
  description: string;
}

export interface ModuleDefinition {
  module: string;
  label: string;
  category: string;
  actions: PermissionAction[];
}

export const PERMISSION_MODULES: ModuleDefinition[] = [
  { module: 'projects', label: 'Projects', category: 'Project Management', actions: ['view', 'create', 'edit', 'delete', 'export', 'assign'] },
  { module: 'schedule', label: 'Planning & Scheduling', category: 'Project Management', actions: ['view', 'create', 'edit', 'delete', 'export'] },
  { module: 'drawings', label: 'Drawings & Design', category: 'Engineering', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { module: 'documents', label: 'Documents', category: 'Collaboration', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { module: 'boq', label: 'BOQ & Estimation', category: 'Commercial', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { module: 'procurement', label: 'Procurement', category: 'Commercial', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { module: 'inventory', label: 'Inventory & Stores', category: 'Commercial', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { module: 'finance', label: 'Finance', category: 'Commercial', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { module: 'contracts', label: 'Contracts & Variations', category: 'Commercial', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { module: 'site', label: 'Site Operations', category: 'Site Operations', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { module: 'labour', label: 'Labour', category: 'Site Operations', actions: ['view', 'create', 'edit', 'delete', 'approve'] },
  { module: 'equipment', label: 'Equipment', category: 'Site Operations', actions: ['view', 'create', 'edit', 'delete', 'assign'] },
  { module: 'quality', label: 'Quality', category: 'Quality & Safety', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { module: 'safety', label: 'Safety', category: 'Quality & Safety', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { module: 'rfis', label: 'RFIs', category: 'Collaboration', actions: ['view', 'create', 'edit', 'delete', 'export'] },
  { module: 'approvals', label: 'Approvals', category: 'Collaboration', actions: ['view', 'create', 'approve'] },
  { module: 'client', label: 'Client Portal', category: 'Collaboration', actions: ['view', 'create', 'edit', 'delete', 'approve'] },
  { module: 'reports', label: 'Reports & Analytics', category: 'Intelligence', actions: ['view', 'export'] },
  { module: 'ai', label: 'AI Assistant', category: 'Intelligence', actions: ['view', 'create'] },
  { module: 'automation', label: 'Workflow Automation', category: 'Intelligence', actions: ['view', 'create', 'edit', 'delete'] },
  { module: 'company', label: 'Company Settings', category: 'Administration', actions: ['view', 'edit'] },
  { module: 'users', label: 'Users & Invitations', category: 'Administration', actions: ['view', 'create', 'edit', 'delete', 'assign'] },
  { module: 'roles', label: 'Roles & Permissions', category: 'Administration', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
  { module: 'integrations', label: 'Integrations', category: 'Administration', actions: ['view', 'create', 'edit', 'delete'] },
  { module: 'audit', label: 'Audit Logs', category: 'Administration', actions: ['view', 'export'] },
];

export const ALL_PERMISSIONS: PermissionDefinition[] = PERMISSION_MODULES.flatMap((mod) =>
  mod.actions.map((action) => ({
    key: `${mod.module}.${action}`,
    label: `${action.charAt(0).toUpperCase()}${action.slice(1)} ${mod.label}`,
    module: mod.module,
    action,
    category: mod.category,
    description: `${action} access to ${mod.label.toLowerCase()}`,
  })),
);

export function expandPermissionPatterns(patterns: string[]): string[] {
  const all = ALL_PERMISSIONS.map((p) => p.key);
  const out = new Set<string>();
  for (const pattern of patterns) {
    if (pattern === '*') {
      all.forEach((key) => out.add(key));
      continue;
    }
    if (pattern.endsWith('.*')) {
      const module = pattern.slice(0, -2);
      all.filter((key) => key.startsWith(`${module}.`)).forEach((key) => out.add(key));
      continue;
    }
    if (all.includes(pattern)) out.add(pattern);
  }
  return [...out];
}

export interface RolePreset {
  key: string;
  name: string;
  description: string;
  permissions: string[];
}

export const ROLE_PRESETS: RolePreset[] = [
  {
    key: 'super_admin',
    name: 'Super Administrator',
    description: 'Platform-level administration across every company.',
    permissions: ['*'],
  },
  {
    key: 'company_owner',
    name: 'Company Owner',
    description: 'Full control of the company workspace and its data.',
    permissions: ['*'],
  },
  {
    key: 'project_director',
    name: 'Project Director',
    description: 'Directs the project portfolio, budgets and approvals.',
    permissions: [
      'projects.*', 'schedule.*', 'drawings.*', 'documents.*', 'boq.view', 'boq.approve', 'boq.export',
      'procurement.*', 'inventory.view', 'inventory.export', 'finance.*', 'contracts.*', 'site.*',
      'labour.view', 'labour.export', 'equipment.view', 'quality.*', 'safety.*', 'rfis.*',
      'approvals.*', 'client.*', 'reports.*', 'ai.*', 'automation.*', 'audit.view', 'users.view',
      'company.view', 'company.edit',
    ],
  },
  {
    key: 'project_manager',
    name: 'Project Manager',
    description: 'Runs day-to-day delivery of assigned projects.',
    permissions: [
      'projects.view', 'projects.create', 'projects.edit', 'projects.export', 'projects.assign',
      'schedule.*', 'drawings.view', 'drawings.create', 'drawings.edit', 'drawings.export',
      'documents.*', 'boq.view', 'boq.create', 'boq.edit', 'boq.export', 'procurement.*',
      'inventory.view', 'inventory.create', 'inventory.edit', 'finance.view', 'contracts.view',
      'site.*', 'labour.*', 'equipment.*', 'quality.*', 'safety.*', 'rfis.*', 'approvals.*',
      'client.*', 'reports.view', 'reports.export', 'ai.*', 'users.view',
    ],
  },
  {
    key: 'architect',
    name: 'Architect',
    description: 'Design authority for drawings and design revisions.',
    permissions: [
      'projects.view', 'schedule.view', 'drawings.*', 'documents.view', 'documents.create',
      'documents.edit', 'documents.export', 'boq.view', 'rfis.*', 'approvals.view',
      'approvals.create', 'reports.view', 'ai.*', 'client.view', 'quality.view',
    ],
  },
  {
    key: 'structural_engineer',
    name: 'Structural Engineer',
    description: 'Structural design, drawings and technical review.',
    permissions: [
      'projects.view', 'schedule.view', 'drawings.*', 'documents.view', 'documents.create',
      'documents.export', 'boq.view', 'rfis.*', 'approvals.create', 'approvals.view',
      'quality.*', 'reports.view', 'ai.*',
    ],
  },
  {
    key: 'quantity_surveyor',
    name: 'Quantity Surveyor',
    description: 'Measurement, BOQ, valuation and cost reporting.',
    permissions: [
      'projects.view', 'schedule.view', 'drawings.view', 'drawings.export', 'documents.view',
      'boq.*', 'procurement.view', 'procurement.create', 'procurement.edit', 'finance.view',
      'contracts.view', 'variation', 'reports.*', 'ai.*', 'approvals.create', 'approvals.view',
    ],
  },
  {
    key: 'site_engineer',
    name: 'Site Engineer',
    description: 'Site execution, daily reporting and inspections.',
    permissions: [
      'projects.view', 'schedule.view', 'schedule.edit', 'drawings.view', 'documents.view',
      'site.*', 'labour.view', 'labour.create', 'labour.edit', 'equipment.view', 'equipment.create',
      'quality.view', 'quality.create', 'safety.view', 'safety.create', 'rfis.create', 'rfis.view',
      'approvals.create', 'approvals.view', 'reports.view', 'ai.*', 'inventory.view',
      'inventory.create',
    ],
  },
  {
    key: 'site_supervisor',
    name: 'Site Supervisor',
    description: 'Field supervision, attendance and progress capture.',
    permissions: [
      'projects.view', 'schedule.view', 'drawings.view', 'documents.view', 'site.view', 'site.create',
      'site.edit', 'labour.view', 'labour.create', 'labour.edit', 'equipment.view', 'quality.view',
      'quality.create', 'safety.view', 'safety.create', 'reports.view', 'ai.view',
    ],
  },
  {
    key: 'procurement_manager',
    name: 'Procurement Manager',
    description: 'Sourcing, purchase orders and supplier management.',
    permissions: [
      'projects.view', 'procurement.*', 'inventory.*', 'finance.view', 'contracts.view',
      'documents.view', 'documents.create', 'reports.*', 'ai.*', 'approvals.create', 'approvals.view',
    ],
  },
  {
    key: 'store_manager',
    name: 'Store Manager',
    description: 'Warehouse stock, receipts and material issues.',
    permissions: [
      'projects.view', 'inventory.*', 'procurement.view', 'reports.view', 'documents.view',
      'ai.view',
    ],
  },
  {
    key: 'finance_manager',
    name: 'Finance Manager',
    description: 'Budgets, invoices, payments and financial controls.',
    permissions: [
      'projects.view', 'finance.*', 'contracts.*', 'boq.view', 'boq.approve', 'boq.export',
      'procurement.view', 'procurement.approve', 'inventory.view', 'reports.*', 'ai.*',
      'approvals.*', 'audit.view',
    ],
  },
  {
    key: 'quality_engineer',
    name: 'Quality Engineer',
    description: 'Inspections, NCRs and quality verification.',
    permissions: [
      'projects.view', 'quality.*', 'drawings.view', 'documents.view', 'documents.create',
      'safety.view', 'rfis.view', 'rfis.create', 'approvals.create', 'approvals.view', 'reports.view',
      'ai.view', 'site.view',
    ],
  },
  {
    key: 'safety_officer',
    name: 'Safety Officer',
    description: 'Safety observations, incidents and corrective action.',
    permissions: [
      'projects.view', 'safety.*', 'quality.view', 'site.view', 'documents.view',
      'documents.create', 'reports.view', 'ai.view', 'approvals.create', 'approvals.view',
    ],
  },
  {
    key: 'contractor',
    name: 'Contractor',
    description: 'External delivery partner with scoped project access.',
    permissions: [
      'projects.view', 'schedule.view', 'drawings.view', 'documents.view', 'documents.create',
      'site.view', 'site.create', 'labour.view', 'labour.create', 'equipment.view', 'rfis.create',
      'rfis.view', 'reports.view',
    ],
  },
  {
    key: 'client',
    name: 'Client',
    description: 'Client portal access to approved project information.',
    permissions: ['client.view', 'documents.view', 'drawings.view', 'reports.view'],
  },
];

export function presetPermissions(roleKey: string): string[] {
  const preset = ROLE_PRESETS.find((r) => r.key === roleKey);
  if (!preset) return [];
  return expandPermissionPatterns(preset.permissions.filter((p) => !p.includes('variation')));
}

export const CLIENT_ROLE_KEY = 'client';
export const ALL_ROLE_KEYS = ROLE_PRESETS.map((r) => r.key);
