export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'money'
  | 'date'
  | 'select'
  | 'ref'
  | 'checkbox'
  | 'json'
  | 'tags';

export interface FieldDef {
  type: FieldType;
  label: string;
  required?: boolean;
  options?: readonly string[];
  ref?: { resourceKey: string; table: string; labelColumn: string };
  min?: number;
  max?: number;
  step?: number;
  default?: unknown;
  readOnly?: boolean;
  help?: string;
}

export interface ResourceDef {
  key: string;
  table: string;
  label: string;
  singular: string;
  description: string;
  module: string;
  scope: 'company' | 'project';
  fields: Record<string, FieldDef>;
  listColumns: string[];
  searchFields: string[];
  defaultSort: string;
  defaultDir?: 'asc' | 'desc';
  softDelete?: boolean;
  hasUpdatedAt?: boolean;
  parent?: { foreignKey: string; resourceKey: string };
  readOnly?: boolean;
  statusField?: string;
  clientVisible?: boolean;
}

export const T = (label: string, extra: Partial<FieldDef> = {}): FieldDef => ({
  type: 'text',
  label,
  ...extra,
});
export const TA = (label: string, extra: Partial<FieldDef> = {}): FieldDef => ({
  type: 'textarea',
  label,
  ...extra,
});
export const N = (label: string, extra: Partial<FieldDef> = {}): FieldDef => ({
  type: 'number',
  label,
  step: 1,
  ...extra,
});
export const MONEY = (label: string, extra: Partial<FieldDef> = {}): FieldDef => ({
  type: 'money',
  label,
  step: 0.01,
  ...extra,
});
export const DATE = (label: string, extra: Partial<FieldDef> = {}): FieldDef => ({
  type: 'date',
  label,
  ...extra,
});
export const SELECT = (label: string, options: readonly string[], extra: Partial<FieldDef> = {}): FieldDef => ({
  type: 'select',
  label,
  options,
  ...extra,
});
export const REF = (
  label: string,
  resourceKey: string,
  table: string,
  labelColumn: string,
  extra: Partial<FieldDef> = {},
): FieldDef => ({
  type: 'ref',
  label,
  ref: { resourceKey, table, labelColumn },
  ...extra,
});
export const CHECK = (label: string, extra: Partial<FieldDef> = {}): FieldDef => ({
  type: 'checkbox',
  label,
  ...extra,
});
export const JSONF = (label: string, extra: Partial<FieldDef> = {}): FieldDef => ({
  type: 'json',
  label,
  ...extra,
});

export const REFS = {
  project: REF('Project', 'projects', 'projects', 'name'),
  user: REF('User', 'users', 'users', 'full_name'),
  contractor: REF('Contractor', 'contractors', 'contractors', 'name'),
  supplier: REF('Supplier', 'suppliers', 'suppliers', 'name'),
  equipment: REF('Equipment', 'equipment', 'equipment', 'name'),
  materialItem: REF('Material', 'material-items', 'material_items', 'name'),
  warehouse: REF('Warehouse', 'warehouses', 'warehouses', 'name'),
  costCode: REF('Cost code', 'cost-codes', 'cost_codes', 'name'),
  building: REF('Building', 'buildings', 'buildings', 'name'),
  floor: REF('Floor', 'floors', 'building_floors', 'name'),
  drawing: REF('Drawing', 'drawings', 'drawings', 'title'),
  template: REF('Inspection template', 'inspection-templates', 'inspection_templates', 'name'),
};
