// Early-stage India compliance screening for a 3D model.
// These are geometric checks against common NBC 2016 / IS 456 practice limits.
// They are NOT an approval, not a substitute for a licensed structural or
// fire consultant, and must be verified against the latest local bye-laws.

import { meshBounds } from './mesh-core';
import type { SceneObject } from './scene-model';

export type ComplianceSeverity = 'pass' | 'review' | 'fail';

export interface ComplianceCheck {
  id: string;
  code: string;
  title: string;
  detail: string;
  severity: ComplianceSeverity;
  objectIds: string[];
  hint: string;
}

function dims(object: SceneObject) {
  const b = meshBounds(object.mesh);
  return {
    w: Math.abs((b.max.x - b.min.x) * object.scale.x),
    d: Math.abs((b.max.y - b.min.y) * object.scale.y),
    h: Math.abs((b.max.z - b.min.z) * object.scale.z),
    min: Math.min(
      Math.abs((b.max.x - b.min.x) * object.scale.x),
      Math.abs((b.max.y - b.min.y) * object.scale.y),
    ),
  };
}

const byName = (objects: SceneObject[], needle: string) =>
  objects.filter((o) => o.visible && o.name.toLowerCase().includes(needle));

export function analyseCompliance(objects: SceneObject[]): ComplianceCheck[] {
  const checks: ComplianceCheck[] = [];
  const visible = objects.filter((o) => o.visible && o.role !== 'helper');

  const columns = byName(visible, 'column');
  const thinColumns = columns.filter((o) => dims(o).min < 0.228);
  checks.push({
    id: 'column-min-size',
    code: 'IS 456 / NBC',
    title: 'RCC column minimum size 230 mm',
    detail: columns.length
      ? `${thinColumns.length} of ${columns.length} columns are thinner than 230 mm.`
      : 'No column parts found — add a frame assembly to run this check.',
    severity: !columns.length ? 'review' : thinColumns.length ? 'fail' : 'pass',
    objectIds: thinColumns.map((o) => o.id),
    hint: 'Increase the column section to at least 230 × 230 mm, then rerun the structural check.',
  });

  const beams = byName(visible, 'beam');
  const slenderBeams = beams.filter((o) => {
    const d = dims(o);
    const span = Math.max(d.w, d.d);
    return d.h > 0 && span / d.h > 20;
  });
  checks.push({
    id: 'beam-span-depth',
    code: 'IS 456 cl. 23.2',
    title: 'Beam span / depth ratio ≤ 20',
    detail: beams.length
      ? `${slenderBeams.length} of ${beams.length} beams exceed span/depth 20 (simply supported screening limit).`
      : 'No beam parts found.',
    severity: !beams.length ? 'review' : slenderBeams.length ? 'fail' : 'pass',
    objectIds: slenderBeams.map((o) => o.id),
    hint: 'Deepen the beam or add an intermediate support; verify deflection with a structural engineer.',
  });

  const stairs = byName(visible, 'stair').concat(byName(visible, 'riser'));
  const narrowStairs = stairs.filter((o) => dims(o).w < 1.0 && dims(o).d < 1.0);
  checks.push({
    id: 'stair-width',
    code: 'NBC 2016 Part 4',
    title: 'Stair / exit width ≥ 1.0 m',
    detail: stairs.length
      ? `${narrowStairs.length} stair part(s) look narrower than 1.0 m.`
      : 'No stair parts found.',
    severity: !stairs.length ? 'review' : narrowStairs.length ? 'review' : 'pass',
    objectIds: narrowStairs.map((o) => o.id),
    hint: 'Keep the clear stair width at 1.0 m or more for a residential building; wider for public occupancy.',
  });

  const parapets = byName(visible, 'parapet').concat(byName(visible, 'railing'));
  const lowParapets = parapets.filter((o) => dims(o).h < 1.0);
  checks.push({
    id: 'parapet-height',
    code: 'NBC 2016 Part 4',
    title: 'Parapet / railing height ≥ 1.0 m',
    detail: parapets.length
      ? `${lowParapets.length} of ${parapets.length} parapets are below 1.0 m.`
      : 'No parapet or railing parts found.',
    severity: !parapets.length ? 'review' : lowParapets.length ? 'fail' : 'pass',
    objectIds: lowParapets.map((o) => o.id),
    hint: 'Raise the parapet to 1.0–1.2 m to meet fall-protection practice.',
  });

  const waterproofing = visible.filter((o) =>
    ['waterproof', 'membrane'].some((needle) => o.name.toLowerCase().includes(needle)) ||
    o.materialId === 'waterproof_membrane' ||
    o.materialId === 'waterproof_bitumen',
  );
  const wetRooms = byName(visible, 'wet');
  checks.push({
    id: 'wet-area-waterproofing',
    code: 'NBC 2016 Part 9',
    title: 'Wet areas have a waterproofing layer',
    detail: wetRooms.length
      ? waterproofing.length
        ? `${waterproofing.length} waterproofing part(s) present for ${wetRooms.length} wet-area part(s).`
        : `${wetRooms.length} wet-area part(s) but no waterproofing layer found.`
      : 'No wet-area parts tagged; add a waterproofing assembly where required.',
    severity: wetRooms.length && !waterproofing.length ? 'review' : 'pass',
    objectIds: [],
    hint: 'Add the “Terrace waterproofing” assembly or tag the membrane material on the wet-area slab.',
  });

  const services = visible.filter((o) => (o.materialId ?? '').match(/pipe|duct|conduit|tray/));
  checks.push({
    id: 'mep-coordination',
    code: 'NBC 2016 Part 8',
    title: 'MEP services are modelled for coordination',
    detail: services.length
      ? `${services.length} service part(s) present — run the simulation clash check.`
      : 'No MEP service parts found.',
    severity: services.length ? 'pass' : 'review',
    objectIds: [],
    hint: 'Add drainage, HVAC or riser assemblies before freezing structural openings.',
  });

  return checks;
}

export function complianceSummary(checks: ComplianceCheck[]) {
  return {
    fail: checks.filter((c) => c.severity === 'fail').length,
    review: checks.filter((c) => c.severity === 'review').length,
    pass: checks.filter((c) => c.severity === 'pass').length,
  };
}
