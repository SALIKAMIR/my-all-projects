import type { ResourceDef } from './types.js';
import { projectResources } from './defs/project.js';
import { complianceResources } from './defs/compliance.js';
import { engineeringResources } from './defs/engineering.js';
import { commercialResources } from './defs/commercial.js';
import { procurementResources } from './defs/procurement.js';
import { operationsResources } from './defs/operations.js';
import { qualityResources } from './defs/quality.js';
import { collaborationResources } from './defs/collaboration.js';
import { systemResources } from './defs/system.js';

export const RESOURCES: ResourceDef[] = [
  ...projectResources,
  ...complianceResources,
  ...engineeringResources,
  ...commercialResources,
  ...procurementResources,
  ...operationsResources,
  ...qualityResources,
  ...collaborationResources,
  ...systemResources,
];

const byKey = new Map(RESOURCES.map((resource) => [resource.key, resource]));

export function getResource(key: string): ResourceDef | undefined {
  return byKey.get(key);
}

export function resourceLabelForTable(table: string): string {
  const found = RESOURCES.find((r) => r.table === table);
  return found?.singular ?? table;
}

export type { ResourceDef } from './types.js';
