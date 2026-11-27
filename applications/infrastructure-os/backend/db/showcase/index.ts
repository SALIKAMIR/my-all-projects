import type { ShowcaseProject } from './types.js';
import { marina } from './projects/marina.js';
import { rayyan } from './projects/rayyan.js';
import { meridian } from './projects/meridian.js';
import { crescent } from './projects/crescent.js';
import { atlas } from './projects/atlas.js';
import { greenfield } from './projects/greenfield.js';

export { buildFloorPlan, buildElevation, planLayers, derivePlanQuantities, PLAN_LAYERS } from './plan.js';
export type { PlanSpec, PlanObject, PlanLayer, DerivedQuantity } from './plan.js';
export type { ShowcaseProject, BuildingSpec, FloorSpec, BoqItemSpec } from './types.js';
export { boqSubtotal } from './types.js';

/**
 * The six showcase projects. Two already exist in the workspace and are
 * completed rather than replaced; four are created by the loader.
 */
export const SHOWCASE_PROJECTS: ShowcaseProject[] = [marina, rayyan, meridian, crescent, atlas, greenfield];

export const SHOWCASE_CODES = SHOWCASE_PROJECTS.map((project) => project.code);

export function showcaseByCode(code: string): ShowcaseProject | undefined {
  return SHOWCASE_PROJECTS.find((project) => project.code === code);
}
