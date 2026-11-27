/**
 * Coordinate, unit conversion, and numeric input helpers for the engineering studio.
 *
 * Internal storage is always millimetres. All display and user input work through
 * the active display unit without mutating persisted geometry.
 */

import type { GeometryUnits, Point } from './geometry-core';

export interface CanonicalPoint {
  x: number;
  y: number;
}

export type CoordinateInputMode = 'absolute' | 'relative' | 'polar' | 'length-angle';

export interface ParsedCoordinate {
  x: number;
  y: number;
  angleDeg?: number;
  lengthMm?: number;
  raw: string;
}

/**
 * Parse a typed coordinate entry.
 *
 * Supported forms:
 *   - Absolute:   "1200,900"   "1200 900"   "1200"
 *   - Relative:   "@120,80"    "@120<45"
 *   - Polar:      "<45"        "1200<45"    "@ <45"
 *   - Length+angle explicit: "L900 A45" (loose, trimmed)
 *
 * The parser is intentionally tolerant and returns the raw string for feedback.
 */
export function parseCoordinateInput(
  raw: string,
  base: CanonicalPoint,
  mode: CoordinateInputMode,
  units: GeometryUnits,
): ParsedCoordinate | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const copy = (mode === 'relative' ? '@' : '') + trimmed;

  // Length-angle explicit: "L900 A45"
  const lengthAngle = trimmed.match(/^[Ll](\d+(?:\.\d+)?)\s*[,-]?\s*[Aa](\d+(?:\.\d+)?)/);
  if (lengthAngle && (mode === 'length-angle' || mode === 'polar')) {
    const length = units.parse(lengthAngle[1]);
    const angleDeg = parseFloat(lengthAngle[2]) || 0;
    return polarToCartesian(base, length, angleDeg, trimmed);
  }

  // Polar: "<45" or "1200<45" or "@<45"
  const polar = copy.match(/^\s*(?:@)?\s*(\d+(?:\.\d+)?)?\s*[,-]?\s*<\s*(\d+(?:\.\d+)?)/);
  if (polar) {
    const length = polar[1] ? units.parse(polar[1]) : 0;
    const angleDeg = parseFloat(polar[2]) || 0;
    return polarToCartesian(base, length, angleDeg, trimmed);
  }

  // Relative: "@dx,dy" or "@dx dy" or "@dx"
  if (copy.startsWith('@')) {
    const payload = copy.slice(1).trim();
    if (!payload) return null;
    const comma = payload.indexOf(',');
    const space = payload.indexOf(' ');
    const sep = comma >= 0 ? comma : space >= 0 ? space : -1;
    if (sep >= 0) {
      const dx = units.parse(payload.slice(0, sep)) || 0;
      const dy = units.parse(payload.slice(sep + 1).trim()) || 0;
      return { x: base.x + dx, y: base.y + dy, raw: trimmed };
    }
    const single = units.parse(payload) || 0;
    return { x: base.x + single, y: base.y, raw: trimmed };
  }

  // Absolute: "x,y" "x y" "x"
  const comma2 = trimmed.indexOf(',');
  const space2 = trimmed.indexOf(' ');
  const sep2 = comma2 >= 0 ? comma2 : space2 >= 0 ? space2 : -1;
  if (sep2 >= 0) {
    const x = units.parse(trimmed.slice(0, sep2)) || 0;
    const y = units.parse(trimmed.slice(sep2 + 1).trim()) || 0;
    return { x, y, raw: trimmed };
  }

  const single = units.parse(trimmed) || 0;
  return { x: single, y: base.y, raw: trimmed };
}

function parseCoordNumber(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return NaN;
  const value = parseFloat(trimmed.replace(/[^\d.eE+\-/]/g, ''));
  return Number.isFinite(value) ? value : NaN;
}

function polarToCartesian(base: CanonicalPoint, lengthMm: number, angleDeg: number, raw: string): ParsedCoordinate {
  const angleRad = (angleDeg * Math.PI) / 180;
  return {
    x: base.x + Math.cos(angleRad) * lengthMm,
    y: base.y + Math.sin(angleRad) * lengthMm,
    angleDeg,
    lengthMm,
    raw,
  };
}

/**
 * Format a world point for input feedback in the active unit.
 */
export function formatPoint(point: CanonicalPoint, units: GeometryUnits, precision = 1): string {
  return `${units.format(point.x, precision)}, ${units.format(point.y, precision)}`;
}

/**
 * Format a length with unit for tool hints and status bar.
 */
export function formatLength(mm: number, units: GeometryUnits, precision = 1): string {
  return units.format(Math.abs(mm), precision);
}

/**
 * Format an angle for tool hints.
 */
export function formatAngle(deg: number, precision = 1): string {
  return `${deg.toFixed(precision)}°`;
}

/**
 * Snap a point to a rectangular grid in world space.
 */
export function snapToGrid(point: CanonicalPoint, gridMm: number, enabled: boolean): CanonicalPoint {
  if (!enabled || gridMm <= 0) return point;
  return {
    x: Math.round(point.x / gridMm) * gridMm,
    y: Math.round(point.y / gridMm) * gridMm,
  };
}

/**
 * Ortho-constrained movement: constrain delta to the nearest axis.
 */
export function snapToOrtho(delta: Point, ortho: boolean): Point {
  if (!ortho) return delta;
  const absDx = Math.abs(delta.x);
  const absDy = Math.abs(delta.y);
  if (absDx >= absDy) return { x: delta.x, y: 0 };
  return { x: 0, y: delta.y };
}

/**
 * Angular snapping for polar tracking.
 */
export function snapAngle(deg: number, tracking: number[] | null): number {
  if (!tracking || tracking.length === 0) return deg;
  let best = deg;
  let bestDiff = Infinity;
  for (const candidate of tracking) {
    let diff = Math.abs(((deg - candidate) % 360 + 540) % 360 - 180);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = candidate;
    }
  }
  return best;
}

/**
 * Common polar tracking increments.
 */
export const DEFAULT_POLAR_ANGLES = [0, 90, 45, 30, 60] as const;

/**
 * Distance in world units between two points.
 */
export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Angle from a to b in degrees, measured from +x axis.
 */
export function angleDeg(a: Point, b: Point): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

/**
 * Component-wise linear interpolation between two points.
 */
export function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Rotate a point around an origin.
 */
export function rotatePoint(point: Point, origin: Point, degrees: number): Point {
  const rad = (degrees * Math.PI) / 180;
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: origin.x + dx * c - dy * s,
    y: origin.y + dx * s + dy * c,
  };
}

/**
 * Constrain a point to lie on the line ab if within snap distance.
 */
export function nearestOnSegment(point: Point, a: Point, b: Point, toleranceMm: number): Point | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return null;
  let t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const closest = { x: a.x + t * dx, y: a.y + t * dy };
  if (Math.hypot(point.x - closest.x, point.y - closest.y) > toleranceMm) return null;
  return closest;
}
