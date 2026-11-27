/**
 * Reusable native component library.
 *
 * A component is a parametric definition, not a picture: inserting one produces
 * real geometry objects (walls, hosted openings, structural members, furniture)
 * that can then be edited, measured and quantified like any other object.
 */

import type { GeometryLayer, GeometryObject, Point } from '../cad/geometry-core';
import { makeObjectId } from '../cad/geometry-core';
import { createObjectFromPoints } from '../cad/commands';
import { UNITS } from '../cad/geometry-core';
import type { WallLike } from '../cad/architectural-objects';

export type ComponentCategory = 'opening' | 'structure' | 'furniture' | 'fixture' | 'annotation' | 'site';
export type ComponentKind =
  | 'single-door'
  | 'double-door'
  | 'slide-door'
  | 'window-fixed'
  | 'window-openable'
  | 'wall-partition'
  | 'wall-external'
  | 'column-rect'
  | 'column-round'
  | 'beam'
  | 'slab'
  | 'stair'
  | 'desk'
  | 'chair'
  | 'workbench'
  | 'toilet'
  | 'sink'
  | 'railing'
  | 'roof'
  | 'foundation'
  | 'kitchen-counter'
  | 'wardrobe'
  | 'bathtub'
  | 'socket'
  | 'switch'
  | 'light'
  | 'pipe'
  | 'planter'
  | 'tile-finish';

export interface ComponentDefinition {
  id: string;
  name: string;
  category: ComponentCategory;
  kind: ComponentKind;
  description: string;
  discipline: GeometryLayer['discipline'];
  /** Primary dimensions in millimetres. */
  widthMm: number;
  depthMm: number;
  heightMm: number;
  materialId: string;
  props: Record<string, unknown>;
  builtin: boolean;
  createdAt?: string;
}

export const BUILTIN_COMPONENTS: ComponentDefinition[] = [
  { id: 'cmp-door-single', name: 'Single door 900', category: 'opening', kind: 'single-door', description: '900 × 2100 mm single leaf door with a hosted opening.', discipline: 'architectural', widthMm: 900, depthMm: 200, heightMm: 2100, materialId: 'mat-timber', props: { sillHeightMm: 0 }, builtin: true },
  { id: 'cmp-door-double', name: 'Double door 1500', category: 'opening', kind: 'double-door', description: '1500 × 2100 mm double leaf door.', discipline: 'architectural', widthMm: 1500, depthMm: 200, heightMm: 2100, materialId: 'mat-timber', props: { sillHeightMm: 0, leaves: 2 }, builtin: true },
  { id: 'cmp-door-slide', name: 'Sliding door 1200', category: 'opening', kind: 'slide-door', description: '1200 × 2100 mm sliding door.', discipline: 'architectural', widthMm: 1200, depthMm: 200, heightMm: 2100, materialId: 'mat-aluminium', props: { sillHeightMm: 0, operation: 'sliding' }, builtin: true },
  { id: 'cmp-window-fixed', name: 'Fixed window 1200', category: 'opening', kind: 'window-fixed', description: '1200 × 1500 mm fixed glazing, 900 mm sill.', discipline: 'architectural', widthMm: 1200, depthMm: 200, heightMm: 1500, materialId: 'mat-glass', props: { sillHeightMm: 900 }, builtin: true },
  { id: 'cmp-window-openable', name: 'Openable window 1500', category: 'opening', kind: 'window-openable', description: '1500 × 1350 mm openable window, 900 mm sill.', discipline: 'architectural', widthMm: 1500, depthMm: 200, heightMm: 1350, materialId: 'mat-aluminium', props: { sillHeightMm: 900 }, builtin: true },
  { id: 'cmp-wall-partition', name: 'Partition wall 100', category: 'structure', kind: 'wall-partition', description: '100 mm metal-stud partition, 2700 mm high.', discipline: 'architectural', widthMm: 100, depthMm: 1000, heightMm: 2700, materialId: 'mat-masonry', props: { thicknessMm: 100, wallType: 'partition' }, builtin: true },
  { id: 'cmp-wall-external', name: 'External wall 250', category: 'structure', kind: 'wall-external', description: '250 mm insulated external wall, 3000 mm high.', discipline: 'architectural', widthMm: 250, depthMm: 1000, heightMm: 3000, materialId: 'mat-brick', props: { thicknessMm: 250, wallType: 'external' }, builtin: true },
  { id: 'cmp-column-rect', name: 'Rectangular column 400 × 400', category: 'structure', kind: 'column-rect', description: '400 × 400 mm reinforced concrete column.', discipline: 'structural', widthMm: 400, depthMm: 400, heightMm: 3000, materialId: 'mat-reinforced-concrete', props: {}, builtin: true },
  { id: 'cmp-column-round', name: 'Circular column Ø400', category: 'structure', kind: 'column-round', description: '400 mm diameter concrete column.', discipline: 'structural', widthMm: 400, depthMm: 400, heightMm: 3000, materialId: 'mat-reinforced-concrete', props: {}, builtin: true },
  { id: 'cmp-beam', name: 'Beam 250 × 450', category: 'structure', kind: 'beam', description: '250 × 450 mm suspended beam, 3000 mm long.', discipline: 'structural', widthMm: 250, depthMm: 3000, heightMm: 450, materialId: 'mat-reinforced-concrete', props: { widthMm: 250, depthMm: 450 }, builtin: true },
  { id: 'cmp-slab', name: 'Slab panel 3 × 3 m', category: 'structure', kind: 'slab', description: '3000 × 3000 mm slab panel, 200 mm thick.', discipline: 'structural', widthMm: 3000, depthMm: 3000, heightMm: 200, materialId: 'mat-concrete', props: { thicknessMm: 200 }, builtin: true },
  { id: 'cmp-stair', name: 'Stair run 1200', category: 'structure', kind: 'stair', description: '1200 mm wide stair run with 16 risers.', discipline: 'architectural', widthMm: 1200, depthMm: 4200, heightMm: 3000, materialId: 'mat-concrete', props: { risers: 16 }, builtin: true },
  { id: 'cmp-desk', name: 'Desk 1600 × 800', category: 'furniture', kind: 'desk', description: 'Workstation desk with a 1600 × 800 mm footprint.', discipline: 'interior', widthMm: 1600, depthMm: 800, heightMm: 750, materialId: 'mat-timber', props: { furniture: true }, builtin: true },
  { id: 'cmp-chair', name: 'Chair 500 × 500', category: 'furniture', kind: 'chair', description: 'Task chair footprint.', discipline: 'interior', widthMm: 500, depthMm: 500, heightMm: 900, materialId: 'mat-generic', props: { furniture: true }, builtin: true },
  { id: 'cmp-workbench', name: 'Workbench 2000 × 750', category: 'furniture', kind: 'workbench', description: 'Site workbench with a 2000 × 750 mm footprint.', discipline: 'interior', widthMm: 2000, depthMm: 750, heightMm: 900, materialId: 'mat-structural-steel', props: { furniture: true }, builtin: true },
  { id: 'cmp-toilet', name: 'WC pan', category: 'fixture', kind: 'toilet', description: 'WC pan and cistern footprint.', discipline: 'plumbing', widthMm: 400, depthMm: 700, heightMm: 800, materialId: 'mat-generic', props: { fixture: true }, builtin: true },
  { id: 'cmp-sink', name: 'Wash basin', category: 'fixture', kind: 'sink', description: 'Wall-hung wash basin footprint.', discipline: 'plumbing', widthMm: 600, depthMm: 450, heightMm: 850, materialId: 'mat-generic', props: { fixture: true }, builtin: true },
  { id: 'cmp-railing', name: 'Safety railing 1200', category: 'structure', kind: 'railing', description: '1200 mm guard rail with posts and two rails.', discipline: 'architectural', widthMm: 1200, depthMm: 100, heightMm: 1100, materialId: 'mat-structural-steel', props: {}, builtin: true },
  { id: 'cmp-roof', name: 'Roof panel 6 × 4 m', category: 'structure', kind: 'roof', description: 'Flat roof panel with a 200 mm build-up.', discipline: 'architectural', widthMm: 6000, depthMm: 4000, heightMm: 200, materialId: 'mat-concrete', props: { thicknessMm: 200 }, builtin: true },
  { id: 'cmp-foundation', name: 'Strip foundation 2 m', category: 'structure', kind: 'foundation', description: '2000 × 600 mm reinforced strip footing.', discipline: 'structural', widthMm: 2000, depthMm: 600, heightMm: 600, materialId: 'mat-reinforced-concrete', props: {}, builtin: true },
  { id: 'cmp-kitchen', name: 'Kitchen counter 2400', category: 'furniture', kind: 'kitchen-counter', description: 'Base cabinets with a 2400 mm worktop.', discipline: 'interior', widthMm: 2400, depthMm: 600, heightMm: 900, materialId: 'mat-timber', props: { furniture: true }, builtin: true },
  { id: 'cmp-wardrobe', name: 'Wardrobe 1800', category: 'furniture', kind: 'wardrobe', description: 'Two-door wardrobe, 1800 × 600 × 2400 mm.', discipline: 'interior', widthMm: 1800, depthMm: 600, heightMm: 2400, materialId: 'mat-timber', props: { furniture: true }, builtin: true },
  { id: 'cmp-bathtub', name: 'Bathtub 1700', category: 'fixture', kind: 'bathtub', description: '1700 × 750 mm built-in bathtub.', discipline: 'plumbing', widthMm: 1700, depthMm: 750, heightMm: 600, materialId: 'mat-generic', props: { fixture: true }, builtin: true },
  { id: 'cmp-socket', name: 'Power socket', category: 'fixture', kind: 'socket', description: '86 × 86 mm modular power socket.', discipline: 'electrical', widthMm: 86, depthMm: 40, heightMm: 86, materialId: 'mat-generic', props: { fixture: true }, builtin: true },
  { id: 'cmp-switch', name: 'Light switch', category: 'fixture', kind: 'switch', description: '86 × 86 mm modular switch plate.', discipline: 'electrical', widthMm: 86, depthMm: 40, heightMm: 86, materialId: 'mat-generic', props: { fixture: true }, builtin: true },
  { id: 'cmp-light', name: 'Pendant light', category: 'fixture', kind: 'light', description: 'Pendant luminaire with a 400 mm shade.', discipline: 'electrical', widthMm: 400, depthMm: 400, heightMm: 500, materialId: 'mat-generic', props: { fixture: true }, builtin: true },
  { id: 'cmp-pipe', name: 'Service pipe 100', category: 'fixture', kind: 'pipe', description: '100 mm vertical service pipe, 3 m long.', discipline: 'plumbing', widthMm: 100, depthMm: 100, heightMm: 3000, materialId: 'mat-structural-steel', props: { fixture: true }, builtin: true },
  { id: 'cmp-planter', name: 'Planter 600', category: 'furniture', kind: 'planter', description: '600 mm exterior planter with foliage.', discipline: 'landscape', widthMm: 600, depthMm: 600, heightMm: 900, materialId: 'mat-generic', props: {}, builtin: true },
  { id: 'cmp-tile', name: 'Floor tile 600', category: 'structure', kind: 'tile-finish', description: '600 × 600 mm floor finish module.', discipline: 'interior', widthMm: 600, depthMm: 600, heightMm: 20, materialId: 'mat-stone', props: {}, builtin: true },
  { id: 'cmp-door-glass', name: 'Glass door 900', category: 'opening', kind: 'single-door', description: '900 × 2100 mm glazed single door.', discipline: 'architectural', widthMm: 900, depthMm: 200, heightMm: 2100, materialId: 'mat-glass', props: { sillHeightMm: 0, glazing: true }, builtin: true },
  { id: 'cmp-door-double-glazed', name: 'Glazed double door 1800', category: 'opening', kind: 'double-door', description: '1800 × 2100 mm glazed double door.', discipline: 'architectural', widthMm: 1800, depthMm: 200, heightMm: 2100, materialId: 'mat-glass', props: { sillHeightMm: 0, leaves: 2, glazing: true }, builtin: true },
  { id: 'cmp-window-sliding', name: 'Sliding window 1800', category: 'opening', kind: 'window-openable', description: '1800 × 1200 mm sliding window, 900 mm sill.', discipline: 'architectural', widthMm: 1800, depthMm: 200, heightMm: 1200, materialId: 'mat-aluminium', props: { sillHeightMm: 900, operation: 'sliding' }, builtin: true },
  { id: 'cmp-window-casement', name: 'Casement window 1200', category: 'opening', kind: 'window-openable', description: '1200 × 1500 mm casement window, 900 mm sill.', discipline: 'architectural', widthMm: 1200, depthMm: 200, heightMm: 1500, materialId: 'mat-aluminium', props: { sillHeightMm: 900, operation: 'casement' }, builtin: true },
  { id: 'cmp-window-skylight', name: 'Skylight 1200', category: 'opening', kind: 'window-fixed', description: '1200 × 900 mm roof skylight.', discipline: 'architectural', widthMm: 1200, depthMm: 1200, heightMm: 200, materialId: 'mat-glass', props: { sillHeightMm: 2700 }, builtin: true },
  { id: 'cmp-wall-cavity', name: 'Cavity wall 300', category: 'structure', kind: 'wall-external', description: '300 mm cavity external wall, 3000 mm high.', discipline: 'architectural', widthMm: 300, depthMm: 1000, heightMm: 3000, materialId: 'mat-brick', props: { thicknessMm: 300, wallType: 'external', cavity: true }, builtin: true },
  { id: 'cmp-wall-retaining', name: 'Retaining wall 250', category: 'structure', kind: 'wall-external', description: '250 mm reinforced retaining wall, 3000 mm high.', discipline: 'structural', widthMm: 250, depthMm: 1000, heightMm: 3000, materialId: 'mat-reinforced-concrete', props: { thicknessMm: 250, wallType: 'retaining' }, builtin: true },
  { id: 'cmp-column-steel', name: 'Steel column 200 × 200', category: 'structure', kind: 'column-rect', description: '200 × 200 mm structural steel column.', discipline: 'structural', widthMm: 200, depthMm: 200, heightMm: 3000, materialId: 'mat-structural-steel', props: {}, builtin: true },
  { id: 'cmp-column-timber', name: 'Timber column 150 × 150', category: 'structure', kind: 'column-rect', description: '150 × 150 mm timber column.', discipline: 'structural', widthMm: 150, depthMm: 150, heightMm: 3000, materialId: 'mat-timber', props: {}, builtin: true },
  { id: 'cmp-brace', name: 'Steel brace 2000', category: 'structure', kind: 'beam', description: '2000 mm diagonal steel brace.', discipline: 'structural', widthMm: 100, depthMm: 2000, heightMm: 150, materialId: 'mat-structural-steel', props: { widthMm: 100, depthMm: 150 }, builtin: true },
  { id: 'cmp-joist', name: 'Floor joist 3000', category: 'structure', kind: 'beam', description: '3000 mm timber floor joist.', discipline: 'structural', widthMm: 50, depthMm: 3000, heightMm: 200, materialId: 'mat-timber', props: { widthMm: 50, depthMm: 200 }, builtin: true },
  { id: 'cmp-foundation-pad', name: 'Pad footing 1500', category: 'structure', kind: 'foundation', description: '1500 × 1500 mm reinforced pad footing.', discipline: 'structural', widthMm: 1500, depthMm: 1500, heightMm: 450, materialId: 'mat-reinforced-concrete', props: {}, builtin: true },
  { id: 'cmp-pile', name: 'Concrete pile Ø450', category: 'structure', kind: 'column-round', description: '450 mm diameter concrete pile.', discipline: 'structural', widthMm: 450, depthMm: 450, heightMm: 6000, materialId: 'mat-reinforced-concrete', props: {}, builtin: true },
  { id: 'cmp-ramp', name: 'Access ramp 2400', category: 'structure', kind: 'slab', description: '2400 × 1200 mm ramp panel.', discipline: 'architectural', widthMm: 2400, depthMm: 1200, heightMm: 150, materialId: 'mat-concrete', props: { thicknessMm: 150, ramp: true }, builtin: true },
  { id: 'cmp-stair-spiral', name: 'Spiral stair 1500', category: 'structure', kind: 'stair', description: '1500 mm diameter spiral stair.', discipline: 'architectural', widthMm: 1500, depthMm: 1500, heightMm: 3000, materialId: 'mat-concrete', props: { risers: 18, spiral: true }, builtin: true },
  { id: 'cmp-railing-glass', name: 'Glass railing 1500', category: 'structure', kind: 'railing', description: '1500 mm glass guard rail.', discipline: 'architectural', widthMm: 1500, depthMm: 100, heightMm: 1100, materialId: 'mat-glass', props: { glazing: true }, builtin: true },
  { id: 'cmp-roof-pitched', name: 'Pitched roof 6 × 4 m', category: 'structure', kind: 'roof', description: '6 × 4 m pitched roof panel.', discipline: 'architectural', widthMm: 6000, depthMm: 4000, heightMm: 1800, materialId: 'mat-roofing', props: { pitched: true }, builtin: true },
  { id: 'cmp-roof-green', name: 'Green roof 6 × 4 m', category: 'structure', kind: 'roof', description: '6 × 4 m green roof assembly.', discipline: 'architectural', widthMm: 6000, depthMm: 4000, heightMm: 350, materialId: 'mat-landscape', props: { green: true }, builtin: true },
  { id: 'cmp-canopy', name: 'Entrance canopy 3000', category: 'structure', kind: 'roof', description: '3000 mm entrance canopy.', discipline: 'architectural', widthMm: 3000, depthMm: 1500, heightMm: 250, materialId: 'mat-aluminium', props: { canopy: true }, builtin: true },
  { id: 'cmp-sofa', name: 'Sofa 2100', category: 'furniture', kind: 'desk', description: 'Three-seat sofa footprint.', discipline: 'interior', widthMm: 2100, depthMm: 900, heightMm: 850, materialId: 'mat-fabric', props: { furniture: true }, builtin: true },
  { id: 'cmp-bed-single', name: 'Single bed 2000', category: 'furniture', kind: 'desk', description: 'Single bed footprint.', discipline: 'interior', widthMm: 2000, depthMm: 1000, heightMm: 500, materialId: 'mat-fabric', props: { furniture: true }, builtin: true },
  { id: 'cmp-bed-double', name: 'Double bed 2000', category: 'furniture', kind: 'desk', description: 'Double bed footprint.', discipline: 'interior', widthMm: 2000, depthMm: 1600, heightMm: 500, materialId: 'mat-fabric', props: { furniture: true }, builtin: true },
  { id: 'cmp-dining-table', name: 'Dining table 1800', category: 'furniture', kind: 'desk', description: 'Dining table footprint.', discipline: 'interior', widthMm: 1800, depthMm: 900, heightMm: 750, materialId: 'mat-timber', props: { furniture: true }, builtin: true },
  { id: 'cmp-cabinet', name: 'Storage cabinet 1200', category: 'furniture', kind: 'wardrobe', description: 'Storage cabinet footprint.', discipline: 'interior', widthMm: 1200, depthMm: 450, heightMm: 2100, materialId: 'mat-timber', props: { furniture: true }, builtin: true },
  { id: 'cmp-shelf', name: 'Wall shelf 1200', category: 'furniture', kind: 'wardrobe', description: 'Wall-mounted shelf module.', discipline: 'interior', widthMm: 1200, depthMm: 300, heightMm: 300, materialId: 'mat-timber', props: { furniture: true }, builtin: true },
  { id: 'cmp-wardrobe-sliding', name: 'Sliding wardrobe 2400', category: 'furniture', kind: 'wardrobe', description: 'Sliding-door wardrobe footprint.', discipline: 'interior', widthMm: 2400, depthMm: 650, heightMm: 2400, materialId: 'mat-timber', props: { furniture: true, sliding: true }, builtin: true },
  { id: 'cmp-shower', name: 'Shower enclosure 900', category: 'fixture', kind: 'bathtub', description: '900 × 900 mm shower enclosure.', discipline: 'plumbing', widthMm: 900, depthMm: 900, heightMm: 2100, materialId: 'mat-glass', props: { fixture: true, shower: true }, builtin: true },
  { id: 'cmp-urinal', name: 'Urinal', category: 'fixture', kind: 'toilet', description: 'Wall-hung urinal footprint.', discipline: 'plumbing', widthMm: 350, depthMm: 350, heightMm: 800, materialId: 'mat-generic', props: { fixture: true }, builtin: true },
  { id: 'cmp-basin-double', name: 'Double basin 1200', category: 'fixture', kind: 'sink', description: '1200 mm double vanity basin.', discipline: 'plumbing', widthMm: 1200, depthMm: 500, heightMm: 850, materialId: 'mat-generic', props: { fixture: true }, builtin: true },
  { id: 'cmp-panel-board', name: 'Distribution board', category: 'fixture', kind: 'socket', description: 'Electrical distribution board.', discipline: 'electrical', widthMm: 600, depthMm: 150, heightMm: 800, materialId: 'mat-generic', props: { fixture: true, electrical: true }, builtin: true },
  { id: 'cmp-downlight', name: 'LED downlight', category: 'fixture', kind: 'light', description: '150 mm LED downlight.', discipline: 'electrical', widthMm: 150, depthMm: 150, heightMm: 100, materialId: 'mat-generic', props: { fixture: true }, builtin: true },
  { id: 'cmp-emergency-light', name: 'Emergency light', category: 'fixture', kind: 'light', description: 'Emergency exit luminaire.', discipline: 'electrical', widthMm: 300, depthMm: 120, heightMm: 120, materialId: 'mat-generic', props: { fixture: true, emergency: true }, builtin: true },
  { id: 'cmp-data-socket', name: 'Data socket', category: 'fixture', kind: 'socket', description: 'RJ45 data socket.', discipline: 'electrical', widthMm: 86, depthMm: 40, heightMm: 86, materialId: 'mat-generic', props: { fixture: true, data: true }, builtin: true },
  { id: 'cmp-dimmer', name: 'Dimmer switch', category: 'fixture', kind: 'switch', description: 'Rotary dimmer switch.', discipline: 'electrical', widthMm: 86, depthMm: 40, heightMm: 86, materialId: 'mat-generic', props: { fixture: true, dimmer: true }, builtin: true },
  { id: 'cmp-valve', name: 'Isolation valve', category: 'fixture', kind: 'pipe', description: 'Pipe isolation valve.', discipline: 'plumbing', widthMm: 120, depthMm: 120, heightMm: 120, materialId: 'mat-structural-steel', props: { fixture: true }, builtin: true },
  { id: 'cmp-tank', name: 'Water tank 1000', category: 'fixture', kind: 'pipe', description: '1000 litre water tank.', discipline: 'plumbing', widthMm: 1000, depthMm: 1000, heightMm: 1200, materialId: 'mat-generic', props: { fixture: true, tank: true }, builtin: true },
  { id: 'cmp-hvac-unit', name: 'HVAC unit 900', category: 'fixture', kind: 'desk', description: '900 mm split AC unit.', discipline: 'hvac', widthMm: 900, depthMm: 300, heightMm: 300, materialId: 'mat-generic', props: { fixture: true, hvac: true }, builtin: true },
  { id: 'cmp-diffuser', name: 'Ceiling diffuser 600', category: 'fixture', kind: 'tile-finish', description: '600 mm square ceiling diffuser.', discipline: 'hvac', widthMm: 600, depthMm: 600, heightMm: 100, materialId: 'mat-generic', props: { fixture: true }, builtin: true },
  { id: 'cmp-fire-extinguisher', name: 'Fire extinguisher', category: 'fixture', kind: 'column-round', description: 'Portable fire extinguisher.', discipline: 'mep', widthMm: 150, depthMm: 150, heightMm: 600, materialId: 'mat-red', props: { fixture: true }, builtin: true },
  { id: 'cmp-sprinkler', name: 'Sprinkler head', category: 'fixture', kind: 'column-round', description: 'Ceiling sprinkler head.', discipline: 'mep', widthMm: 80, depthMm: 80, heightMm: 80, materialId: 'mat-red', props: { fixture: true }, builtin: true },
  { id: 'cmp-tree', name: 'Tree 4000', category: 'furniture', kind: 'planter', description: 'Mature tree canopy.', discipline: 'landscape', widthMm: 4000, depthMm: 4000, heightMm: 6000, materialId: 'mat-landscape', props: { tree: true }, builtin: true },
  { id: 'cmp-bench', name: 'Bench 1800', category: 'furniture', kind: 'desk', description: 'Park bench.', discipline: 'landscape', widthMm: 1800, depthMm: 600, heightMm: 450, materialId: 'mat-timber', props: { furniture: true }, builtin: true },
  { id: 'cmp-fence', name: 'Fence panel 2000', category: 'structure', kind: 'wall-partition', description: '2000 mm fence panel.', discipline: 'landscape', widthMm: 100, depthMm: 2000, heightMm: 1200, materialId: 'mat-structural-steel', props: { thicknessMm: 100, wallType: 'fence' }, builtin: true },
  { id: 'cmp-gate', name: 'Gate 3000', category: 'opening', kind: 'single-door', description: '3000 mm site gate.', discipline: 'landscape', widthMm: 3000, depthMm: 200, heightMm: 2000, materialId: 'mat-structural-steel', props: { sillHeightMm: 0, gate: true }, builtin: true },
  { id: 'cmp-parking', name: 'Parking bay 2500', category: 'structure', kind: 'slab', description: '2500 × 5000 mm parking bay.', discipline: 'civil', widthMm: 2500, depthMm: 5000, heightMm: 50, materialId: 'mat-concrete', props: { thicknessMm: 50, parking: true }, builtin: true },
  { id: 'cmp-manhole', name: 'Manhole 600', category: 'structure', kind: 'slab', description: '600 mm square manhole cover.', discipline: 'civil', widthMm: 600, depthMm: 600, heightMm: 50, materialId: 'mat-concrete', props: { thicknessMm: 50, manhole: true }, builtin: true },
  { id: 'cmp-lamp-post', name: 'Lamp post', category: 'fixture', kind: 'column-round', description: 'Street lamp post.', discipline: 'electrical', widthMm: 150, depthMm: 150, heightMm: 4000, materialId: 'mat-structural-steel', props: { fixture: true, lighting: true }, builtin: true },
  { id: 'cmp-north-arrow', name: 'North arrow', category: 'annotation', kind: 'tile-finish', description: 'North arrow annotation.', discipline: 'annotations', widthMm: 300, depthMm: 300, heightMm: 10, materialId: 'mat-generic', props: { annotation: true }, builtin: true },
  { id: 'cmp-scale-bar', name: 'Scale bar 5000', category: 'annotation', kind: 'tile-finish', description: '5000 mm scale bar.', discipline: 'annotations', widthMm: 5000, depthMm: 100, heightMm: 10, materialId: 'mat-generic', props: { annotation: true }, builtin: true },
];

export interface InsertComponentOptions {
  component: ComponentDefinition;
  layer: GeometryLayer;
  /** Insertion point in plan millimetres. */
  base: Point;
  /** Rotation in degrees. */
  rotation?: number;
  /** Host wall when inserting a door or window. */
  hostWall?: WallLike | null;
  /** Offset along the host wall, in millimetres. */
  offsetAlongWallMm?: number;
}

export interface InsertionResult {
  objects: GeometryObject[];
  warning?: string;
}

/** Insert a component, producing real editable geometry. */
export function insertComponent(options: InsertComponentOptions): InsertionResult {
  const { component, layer, base } = options;
  const rotation = options.rotation ?? 0;
  const units = UNITS.mm;
  const objects: GeometryObject[] = [];
  const rot = (point: Point): Point => {
    const radians = (rotation * Math.PI) / 180;
    const dx = point.x - base.x;
    const dy = point.y - base.y;
    return {
      x: base.x + dx * Math.cos(radians) - dy * Math.sin(radians),
      y: base.y + dx * Math.sin(radians) + dy * Math.cos(radians),
    };
  };

  const props = { ...component.props, materialId: component.materialId, componentId: component.id, componentName: component.name };

  switch (component.kind) {
    case 'single-door':
    case 'double-door':
    case 'slide-door': {
      if (!options.hostWall) {
        return { objects: [], warning: 'Doors must be hosted by a wall — select a wall before inserting this component' };
      }
      const offset = options.offsetAlongWallMm ?? Math.max(0, options.hostWall.thicknessMm);
      const positionAlong = Math.max(
        0,
        Math.min(
          Math.hypot(options.hostWall.end.x - options.hostWall.start.x, options.hostWall.end.y - options.hostWall.start.y) - component.widthMm,
          offset,
        ),
      );
      const length = Math.hypot(options.hostWall.end.x - options.hostWall.start.x, options.hostWall.end.y - options.hostWall.start.y) || 1;
      const dir = {
        x: (options.hostWall.end.x - options.hostWall.start.x) / length,
        y: (options.hostWall.end.y - options.hostWall.start.y) / length,
      };
      const start = {
        x: options.hostWall.start.x + dir.x * positionAlong,
        y: options.hostWall.start.y + dir.y * positionAlong,
      };
      const end = { x: start.x + dir.x * component.widthMm, y: start.y + dir.y * component.widthMm };
      const door = createObjectFromPoints({
        type: 'door',
        layer,
        points: [start, end],
        units,
        label: component.name,
        props: {
          ...props,
          hostWallId: options.hostWall.id,
          widthMm: component.widthMm,
          heightMm: component.heightMm,
          sillHeightMm: 0,
          positionMm: positionAlong,
          thicknessMm: options.hostWall.thicknessMm,
        },
      });
      if (door) objects.push(door);
      break;
    }
    case 'window-fixed':
    case 'window-openable': {
      if (!options.hostWall) {
        return { objects: [], warning: 'Windows must be hosted by a wall — select a wall before inserting this component' };
      }
      const length = Math.hypot(options.hostWall.end.x - options.hostWall.start.x, options.hostWall.end.y - options.hostWall.start.y) || 1;
      const dir = {
        x: (options.hostWall.end.x - options.hostWall.start.x) / length,
        y: (options.hostWall.end.y - options.hostWall.start.y) / length,
      };
      const positionAlong = Math.max(0, Math.min(length - component.widthMm, options.offsetAlongWallMm ?? length / 2 - component.widthMm / 2));
      const start = {
        x: options.hostWall.start.x + dir.x * positionAlong,
        y: options.hostWall.start.y + dir.y * positionAlong,
      };
      const end = { x: start.x + dir.x * component.widthMm, y: start.y + dir.y * component.widthMm };
      const window = createObjectFromPoints({
        type: 'window',
        layer,
        points: [start, end],
        units,
        label: component.name,
        props: {
          ...props,
          hostWallId: options.hostWall.id,
          widthMm: component.widthMm,
          heightMm: component.heightMm,
          sillHeightMm: (component.props.sillHeightMm as number) ?? 900,
          positionMm: positionAlong,
          thicknessMm: options.hostWall.thicknessMm,
        },
      });
      if (window) objects.push(window);
      break;
    }
    case 'wall-partition':
    case 'wall-external': {
      const start = rot({ x: base.x - component.depthMm / 2, y: base.y });
      const end = rot({ x: base.x + component.depthMm / 2, y: base.y });
      const wall = createObjectFromPoints({
        type: 'wall',
        layer,
        points: [start, end],
        units,
        heightMm: component.heightMm,
        props: { ...props, thicknessMm: component.widthMm, heightMm: component.heightMm, wallType: component.kind === 'wall-external' ? 'external' : 'partition' },
      });
      if (wall) objects.push(wall);
      break;
    }
    case 'column-rect': {
      const corner = rot({ x: base.x - component.widthMm / 2, y: base.y - component.depthMm / 2 });
      const opposite = rot({ x: base.x + component.widthMm / 2, y: base.y + component.depthMm / 2 });
      const column = createObjectFromPoints({
        type: 'column',
        layer,
        points: [corner, opposite],
        units,
        heightMm: component.heightMm,
        label: 'C',
        props: { ...props, heightMm: component.heightMm },
      });
      if (column) objects.push(column);
      break;
    }
    case 'column-round': {
      const column = createObjectFromPoints({
        type: 'circle',
        layer,
        points: [base, { x: base.x + component.widthMm / 2, y: base.y }],
        units,
        label: 'C',
        props: { ...props, heightMm: component.heightMm },
      });
      if (column) objects.push(column);
      break;
    }
    case 'beam': {
      const start = rot({ x: base.x - component.depthMm / 2, y: base.y });
      const end = rot({ x: base.x + component.depthMm / 2, y: base.y });
      const beam = createObjectFromPoints({
        type: 'beam',
        layer,
        points: [start, end],
        units,
        props: { ...props, widthMm: component.widthMm, depthMm: component.heightMm },
      });
      if (beam) objects.push(beam);
      break;
    }
    case 'slab': {
      const corners = [
        rot({ x: base.x - component.widthMm / 2, y: base.y - component.depthMm / 2 }),
        rot({ x: base.x + component.widthMm / 2, y: base.y - component.depthMm / 2 }),
        rot({ x: base.x + component.widthMm / 2, y: base.y + component.depthMm / 2 }),
        rot({ x: base.x - component.widthMm / 2, y: base.y + component.depthMm / 2 }),
      ];
      const slab = createObjectFromPoints({
        type: 'slab',
        layer,
        points: corners,
        units,
        props: { ...props, thicknessMm: component.heightMm },
      });
      if (slab) objects.push(slab);
      break;
    }
    case 'stair': {
      const corner = rot({ x: base.x - component.widthMm / 2, y: base.y - component.depthMm / 2 });
      const opposite = rot({ x: base.x + component.widthMm / 2, y: base.y + component.depthMm / 2 });
      const stair = createObjectFromPoints({
        type: 'stair',
        layer,
        points: [corner, opposite],
        units,
        props,
      });
      if (stair) objects.push(stair);
      break;
    }
    case 'desk':
    case 'chair':
    case 'workbench':
    case 'toilet':
    case 'sink':
    case 'railing':
    case 'roof':
    case 'foundation':
    case 'kitchen-counter':
    case 'wardrobe':
    case 'bathtub':
    case 'socket':
    case 'switch':
    case 'light':
    case 'pipe':
    case 'planter':
    case 'tile-finish': {
      const corner = rot({ x: base.x - component.widthMm / 2, y: base.y - component.depthMm / 2 });
      const opposite = rot({ x: base.x + component.widthMm / 2, y: base.y + component.depthMm / 2 });
      const furniture: GeometryObject = {
        id: makeObjectId(),
        type: 'rectangle',
        layerId: layer.id,
        color: layer.color,
        strokeWidth: 40,
        category: 'component',
        points: [
          corner,
          rot({ x: base.x + component.widthMm / 2, y: base.y - component.depthMm / 2 }),
          opposite,
          rot({ x: base.x - component.widthMm / 2, y: base.y + component.depthMm / 2 }),
        ],
        label: component.name,
        props: { ...props, heightMm: component.heightMm, componentKind: component.kind },
        createdAt: new Date().toISOString(),
      };
      objects.push(furniture);
      break;
    }
    default:
      return { objects: [], warning: 'This component kind cannot be inserted yet' };
  }

  return { objects };
}

/** SVG preview paths (100 × 100 viewBox) so the library shows real geometry. */
export function componentPreview(component: ComponentDefinition): string[] {
  switch (component.kind) {
    case 'single-door':
    case 'double-door':
    case 'slide-door':
      return ['M20 80 L80 80', 'M20 80 L20 30', 'M20 30 A50 50 0 0 1 70 80'];
    case 'window-fixed':
    case 'window-openable':
      return ['M15 45 L85 45 L85 70 L15 70 Z', 'M50 45 L50 70', 'M15 57 L85 57'];
    case 'wall-partition':
    case 'wall-external':
      return ['M10 45 L90 45 L90 60 L10 60 Z'];
    case 'column-rect':
      return ['M30 25 L70 25 L70 75 L30 75 Z'];
    case 'column-round':
      return ['M50 50 m-28 0 a28 28 0 1 0 56 0 a28 28 0 1 0 -56 0'];
    case 'beam':
      return ['M10 35 L90 35 L90 65 L10 65 Z', 'M30 35 L30 65', 'M60 35 L60 65'];
    case 'slab':
      return ['M10 40 L60 20 L90 40 L40 65 Z'];
    case 'stair':
      return ['M20 20 L20 80 L80 80', 'M20 35 L35 35 L35 50 L50 50 L50 65 L65 65 L65 80'];
    case 'desk':
    case 'workbench':
      return ['M15 35 L85 35 L85 70 L15 70 Z', 'M15 52 L85 52'];
    case 'chair':
      return ['M40 25 L60 25 L60 70 L40 70 Z', 'M35 70 L65 70'];
    case 'toilet':
    case 'sink':
      return ['M35 30 L65 30 L65 75 L35 75 Z', 'M35 45 L65 45'];
    case 'railing':
      return ['M15 35 L85 35', 'M15 60 L85 60', 'M20 35 L20 72', 'M40 35 L40 72', 'M60 35 L60 72', 'M80 35 L80 72'];
    case 'roof':
      return ['M10 55 L50 28 L90 55', 'M18 55 L50 35 L82 55', 'M18 55 L82 55'];
    case 'foundation':
      return ['M12 48 L88 48 L88 70 L12 70 Z', 'M12 58 L88 58'];
    case 'kitchen-counter':
      return ['M12 38 L88 38 L88 66 L12 66 Z', 'M40 38 L40 66', 'M60 38 L60 66', 'M12 44 L88 44'];
    case 'wardrobe':
      return ['M25 20 L75 20 L75 82 L25 82 Z', 'M50 20 L50 82', 'M45 50 L48 50', 'M52 50 L55 50'];
    case 'bathtub':
      return ['M15 30 L85 30 L85 72 L15 72 Z', 'M22 37 L78 37 L78 65 L22 65 Z', 'M70 22 L70 30'];
    case 'socket':
    case 'switch':
      return ['M32 32 L68 32 L68 68 L32 68 Z', 'M42 45 L58 45', 'M42 55 L58 55'];
    case 'light':
      return ['M50 18 A24 24 0 0 1 74 42 L50 58 L26 42 A24 24 0 0 1 50 18 Z', 'M50 58 L50 80', 'M42 80 L58 80'];
    case 'pipe':
      return ['M38 15 L62 15 L62 85 L38 85 Z', 'M34 25 L66 25', 'M34 75 L66 75'];
    case 'planter':
      return ['M32 50 L68 50 L62 82 L38 82 Z', 'M50 50 C30 40 34 18 50 22 C66 18 70 40 50 50 Z'];
    case 'tile-finish':
      return ['M12 12 L88 12 L88 88 L12 88 Z', 'M12 50 L88 50', 'M50 12 L50 88'];
    default:
      return ['M20 20 L80 20 L80 80 L20 80 Z'];
  }
}

export function categoryLabel(category: ComponentCategory): string {
  return category.charAt(0).toUpperCase() + category.slice(1);
}
