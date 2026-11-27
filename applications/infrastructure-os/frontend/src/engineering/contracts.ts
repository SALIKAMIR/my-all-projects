import type { BuildingStudioContext } from '@studio/core/contract';

/**
 * Build the context passed to Building Studio.
 *
 * The studio shares the main application's database, API client and project
 * selection; it never creates its own records store.
 */
export function buildingStudioContext(input: {
  projectId?: string | null;
  buildingId?: string | null;
  drawingId?: string | null;
  permissions?: string[];
  onExit: () => void;
}): BuildingStudioContext {
  return {
    projectId: input.projectId ?? undefined,
    buildingId: input.buildingId ?? undefined,
    drawingId: input.drawingId ?? undefined,
    locale: 'en-IN',
    currency: 'INR',
    unitSystem: 'feet-inches',
    permissions: input.permissions,
    onExit: input.onExit,
  };
}
