/**
 * Main-application integration boundary for the Building Studio.
 *
 * Everything outside `building-studio/` imports engineering pages through this
 * file. It keeps route wiring in one place and documents what the studio
 * exposes to the application.
 */
export {
  EngineeringLayout,
  DrawingsPage,
  DrawingStudioIndex,
  DesignStudioPage,
  ModelStudioPage,
  ModelerWorkspace,
  BimPage,
  ModelRevisionsPage,
  QuantitiesPage,
  LibraryPage,
  ENGINEERING_TABS,
} from '@studio/index';
export type { BuildingStudioContext } from '@studio/core/contract';
