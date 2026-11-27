/**
 * Integration contract between the main application and Building Studio.
 *
 * The studio is not a separate application: it reads and writes the same
 * project/drawing/model records through the shared API, and receives its
 * context from the main application shell.
 */
export interface BuildingStudioContext {
  /** Project the studio is currently scoped to, if the user picked one. */
  projectId?: string;
  /** Building within that project, when a building context is active. */
  buildingId?: string;
  /** Drawing currently open in the studio. */
  drawingId?: string;
  /** Application locale, always `en-IN` for this deployment. */
  locale: string;
  /** Display currency for any commercial value shown inside the studio. */
  currency: string;
  /** Default engineering measurements for this release: feet and inches. */
  unitSystem: 'feet-inches';
  /** Optional permission list mirrored from the main application. */
  permissions?: string[];
  /** Leave the studio and return to the main application. */
  onExit: () => void;
}

export const DEFAULT_STUDIO_CONTEXT: Omit<BuildingStudioContext, 'onExit'> = {
  locale: 'en-IN',
  currency: 'INR',
  unitSystem: 'feet-inches',
};
