export interface RoleOption {
  key: string;
  name: string;
  description: string | null;
  userId: string;
  userName: string;
}

export interface Me {
  user: {
    id: string;
    email: string;
    fullName: string;
    jobTitle: string | null;
    avatarUrl: string | null;
    isSuperAdmin: boolean;
    mustChangePassword: boolean;
  } | null;
  company: { id: string; name: string; currency: string; isSample: boolean; timezone: string } | null;
  memberships: { id: string; name: string; roleKey: string; roleName: string; isSample: boolean; currency: string }[];
  permissions: string[];
  permissionCatalog: { key: string; label: string; module: string; action: string; category: string; description: string }[];
  roles: RoleOption[];
  activeRole: string | null;
  mode: 'local';
  securityNotice: string;
  network: { host: string; publicExposureAllowed: boolean };
  ai: { provider: string; configured: boolean };
}

export interface ProjectSummary {
  id: string;
  code: string;
  name: string;
  status: string;
  priority: string;
  health: 'on_track' | 'at_risk' | 'critical' | 'not_assessed';
  client_name: string | null;
  start_date: string | null;
  planned_end_date: string | null;
  approved_budget: string;
  contract_value: string;
  actual_expenditure: string;
  committed_payable: string;
  receivables_outstanding: string;
  avg_progress: string;
  task_count: number;
  completed_tasks: number;
  overdue_tasks: number;
  overdue_milestones: number;
  open_ncrs: number;
  critical_risks: number;
  pending_approvals: number;
  currency: string;
  description: string | null;
  project_type: string;
  city: string | null;
  country: string | null;
  state_code?: string | null;
  district?: string | null;
  pin_code?: string | null;
  site_gstin?: string | null;
  place_of_supply?: string | null;
  site_address: string | null;
  manager_user_id: string | null;
  created_at: string;
}

export interface ScheduleTask {
  id: string;
  name: string;
  wbs_code: string | null;
  start_date: string;
  end_date: string;
  duration_days: number;
  progress: string;
  status: string;
  priority: string;
  phase_id: string | null;
  parent_task_id: string | null;
  assignee_name?: string | null;
  assignee_user_id: string | null;
  contractor_name?: string | null;
  is_milestone: boolean;
  baseline_start: string | null;
  baseline_end: string | null;
  sort_order: number;
}

export interface Dependency {
  id: string;
  predecessor_id: string;
  successor_id: string;
  type: 'FS' | 'SS' | 'FF' | 'SF';
  lag_days: number;
}

export interface ResourceField {
  type: string;
  label: string;
  required?: boolean;
  options?: string[];
  ref?: { resourceKey: string; table: string; labelColumn: string };
  min?: number;
  max?: number;
  step?: number;
  default?: unknown;
  readOnly?: boolean;
  help?: string;
}

export interface ResourceMeta {
  key: string;
  table: string;
  label: string;
  singular: string;
  description: string;
  module: string;
  scope: 'company' | 'project';
  fields: Record<string, ResourceField>;
  listColumns: string[];
  searchFields: string[];
  defaultSort: string;
  defaultDir: 'asc' | 'desc';
  readOnly: boolean;
  statusField: string | null;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface ResourceListResponse {
  rows: Record<string, unknown>[];
  refs: Record<string, Record<string, string>>;
  total: number;
  page: number;
  limit: number;
}
