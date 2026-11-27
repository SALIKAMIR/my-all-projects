/**
 * Public surface of the Building Studio module.
 *
 * The main application should import only from this file (or through
 * `src/engineering/workspace-entry.tsx`), never from internal folders.
 */
export { EngineeringLayout } from './workspace/EngineeringLayout';
export { ENGINEERING_TABS } from './workspace/navigation';
export { DrawingsPage } from './drawing-register/DrawingsPage';
export { DrawingStudioIndex } from './drawing-register/DrawingStudioIndex';
export { DesignStudioPage } from './drawing-studio/DesignStudioPage';
export { ModelStudioPage } from './model-studio/ModelStudioPage';
export { ModelerWorkspace } from './modeler/ModelerWorkspace';
export { BimPage } from './bim/BimPage';
export { ModelRevisionsPage } from './bim/ModelRevisionsPage';
export { QuantitiesPage } from './quantities/QuantitiesPage';
export { LibraryPage } from './component-library/LibraryPage';
export type { BuildingStudioContext } from './core/contract';
