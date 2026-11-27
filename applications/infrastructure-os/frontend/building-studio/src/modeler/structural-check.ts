// Lightweight geometric "can this stand?" check used by the Simulation panel.
// It is deliberately a first-pass rules engine (support, slenderness, bearing,
// clashes) rather than a full FEM solve — it catches the mistakes that actually
// stop a site, on a low-end device, without a solver download.

import { meshBounds, type Mesh } from './mesh-core';
import { measureVolume, transformedMesh } from '../core/measure';
import { materialById } from './materials';
import type { SceneObject } from './scene-model';

export type IssueSeverity = 'critical' | 'warning' | 'info';

export interface StructuralIssue {
  id: string;
  severity: IssueSeverity;
  title: string;
  detail: string;
  suggestion: string;
  objectIds: string[];
}

export interface StructuralReport {
  issues: StructuralIssue[];
  criticalCount: number;
  warningCount: number;
  byObject: Map<string, IssueSeverity>;
  grounded: number;
  total: number;
}

interface Footprint {
  object: SceneObject;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  volume: number;
  mesh: Mesh;
}

function footprintOf(object: SceneObject, mesh: Mesh): Footprint {
  const bounds = meshBounds(mesh);
  const sx = Math.abs(object.scale.x) || 1;
  const sy = Math.abs(object.scale.y) || 1;
  const sz = Math.abs(object.scale.z) || 1;
  return {
    object,
    mesh,
    minX: bounds.min.x * sx + object.position.x,
    maxX: bounds.max.x * sx + object.position.x,
    minY: bounds.min.y * sy + object.position.y,
    maxY: bounds.max.y * sy + object.position.y,
    minZ: bounds.min.z * sz + object.position.z,
    maxZ: bounds.max.z * sz + object.position.z,
    // Measured from the transformed solid so non-uniform scale is applied per axis.
    volume: measureVolume(transformedMesh(mesh, { scale: object.scale }), { requireClosed: false }).volumeM3,
  };
}

function overlapRatio(a: Footprint, b: Footprint): number {
  const x = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
  const y = Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
  const area = Math.max(1e-6, (a.maxX - a.minX) * (a.maxY - a.minY));
  return (x * y) / area;
}

function volumeClash(a: Footprint, b: Footprint): number {
  const x = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
  const y = Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
  const z = Math.max(0, Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ));
  const inter = x * y * z;
  const smaller = Math.max(1e-9, Math.min(a.volume, b.volume));
  return inter / smaller;
}

export function analyseStructure(objects: SceneObject[]): StructuralReport {
  // Helpers (boolean cutters, guides) are not built structure and must not be
  // reported as unsupported bodies or clashes.
  const visible = objects.filter((object) => object.visible && object.role !== 'helper');
  const bodies = visible.map((object) => footprintOf(object, object.mesh));
  const ground = bodies.length ? Math.min(...bodies.map((body) => body.minZ)) : 0;
  const issues: StructuralIssue[] = [];
  const byObject = new Map<string, IssueSeverity>();

  const flag = (objectId: string, severity: IssueSeverity) => {
    const current = byObject.get(objectId);
    if (!current || severity === 'critical' || (severity === 'warning' && current === 'info')) {
      byObject.set(objectId, severity);
    }
  };

  let grounded = 0;

  for (const body of bodies) {
    const object = body.object;
    const height = body.maxZ - body.minZ;
    const width = Math.max(1e-6, body.maxX - body.minX);
    const depth = Math.max(1e-6, body.maxY - body.minY);
    const footprintArea = width * depth;
    const slim = Math.min(width, depth);

    const supports = bodies.filter(
      (other) =>
        other !== body &&
        Math.abs(other.maxZ - body.minZ) < Math.max(0.08, height * 0.05) &&
        overlapRatio(body, other) > 0.2,
    );
    const onGround = body.minZ - ground < 0.08;

    if (!onGround && supports.length === 0) {
      issues.push({
        id: `unsupported-${object.id}`,
        severity: 'critical',
        title: `${object.name} has no support`,
        detail: `Its lowest face sits ${(body.minZ - ground).toFixed(2)} m above the ground plane with nothing beneath it, so gravity would bring it down.`,
        suggestion: 'Move it down onto a slab/beam, add a column underneath, or extend the object to ground.',
        objectIds: [object.id],
      });
      flag(object.id, 'critical');
    } else if (onGround) {
      grounded += 1;
    }

    if (height > 0.4 && height / slim > 12) {
      issues.push({
        id: `slender-${object.id}`,
        severity: 'warning',
        title: `${object.name} is slender`,
        detail: `Height ${height.toFixed(2)} m against a ${slim.toFixed(2)} m base (ratio ${(height / slim).toFixed(1)}:1). Anything above 12:1 is prone to buckling and site damage.`,
        suggestion: 'Widen the section, brace it to a neighbour, or split it into shorter members.',
        objectIds: [object.id],
      });
      flag(object.id, 'warning');
    }

    if (body.volume > 0.001) {
      const material = materialById(object.materialId);
      const mass = body.volume * material.densityKgM3;
      const pressure = (mass * 9.81) / 1000 / footprintArea; // kPa
      if (pressure > 2500) {
        issues.push({
          id: `bearing-${object.id}`,
          severity: 'warning',
          title: `${object.name} overloads its bearing area`,
          detail: `≈${mass.toFixed(0)} kg over ${footprintArea.toFixed(2)} m² gives ${pressure.toFixed(0)} kPa — above a typical 2,500 kPa safe bearing for Delhi soil.`,
          suggestion: 'Add a wider footing or spread the load with a plinth/raft under this member.',
          objectIds: [object.id],
        });
        flag(object.id, 'warning');
      }
    }

    if (onGround && height > 0.05 && footprintArea < 0.02) {
      issues.push({
        id: `overturn-${object.id}`,
        severity: 'warning',
        title: `${object.name} has a tiny footprint`,
        detail: `Only ${(footprintArea * 10000).toFixed(0)} cm² touches the ground; lateral wind or a site nudge can topple it.`,
        suggestion: 'Increase the base size or fix it to the slab with a base plate.',
        objectIds: [object.id],
      });
      flag(object.id, 'warning');
    }

    if (!object.materialId) {
      issues.push({
        id: `material-${object.id}`,
        severity: 'info',
        title: `${object.name} has no material`,
        detail: 'Without a material the cost estimate falls back to M25 concrete.',
        suggestion: 'Pick a material in the Material panel so quantities and cost are accurate.',
        objectIds: [object.id],
      });
      flag(object.id, 'info');
    }
  }

  // Interpenetration between different parts.
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const ratio = volumeClash(bodies[i], bodies[j]);
      if (ratio > 0.35) {
        issues.push({
          id: `clash-${bodies[i].object.id}-${bodies[j].object.id}`,
          severity: 'warning',
          title: `${bodies[i].object.name} clashes with ${bodies[j].object.name}`,
          detail: `${(ratio * 100).toFixed(0)}% of the smaller part sits inside the other. Formwork and services cannot pass through.`,
          suggestion: 'Move one part clear, or deliberately merge them if the overlap is intended.',
          objectIds: [bodies[i].object.id, bodies[j].object.id],
        });
        flag(bodies[i].object.id, 'warning');
        flag(bodies[j].object.id, 'warning');
      }
    }
  }

  const order: Record<IssueSeverity, number> = { critical: 0, warning: 1, info: 2 };
  issues.sort((a, b) => order[a.severity] - order[b.severity]);

  return {
    issues,
    criticalCount: issues.filter((issue) => issue.severity === 'critical').length,
    warningCount: issues.filter((issue) => issue.severity === 'warning').length,
    byObject,
    grounded,
    total: bodies.length,
  };
}

