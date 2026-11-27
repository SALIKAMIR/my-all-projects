import type { GeometryObject } from './geometry-core';

/**
 * Plan colour system.
 *
 * Colour supports recognition, but it is never the only cue: symbols, fills,
 * line weights and labels carry the meaning too. Each architectural type has a
 * distinct hue that stays legible on the dark drawing canvas.
 */
export const ELEMENT_COLORS = {
  wall: '#C9D4E2',
  wallExternal: '#E7EEF7',
  wallStructural: '#F0B45A',
  wallExisting: '#93A4B8',
  door: '#59D3E8',
  window: '#45E0C0',
  stair: '#B49CFF',
  column: '#F2C14E',
  beam: '#F09A5A',
  slab: '#8FA6C0',
  room: '#7FB2F0',
  furniture: '#8FD3A0',
  fixture: '#6FC3E8',
  electrical: '#F2D24C',
  plumbing: '#5AB8F0',
  hatch: '#8296AC',
  annotation: '#9AE6B4',
  dimension: '#93A7BC',
  linework: '#B9C6D6',
  structuralLine: '#D8B27C',
} as const;

const LEGACY_LAYER_COLORS = new Set([
  '#e5e7eb',
  '#e4e9f0',
  '#f59e0b',
  '#f3b24a',
  '#93c5fd',
  '#7fb2f0',
  '#34d399',
  '#9aa3ae',
  '#c3cbd8',
  '#b9c7da',
  '#9fb4cc',
  '#8fa6c0',
  '#f2c94c',
  '#5ac8fa',
  '#7ed3a6',
  '#8fa3b8',
  '#9ae6b4',
  '#9aa9b6',
]);

/** Resolve the plan colour for an object, honouring an explicit override. */
export function elementColor(object: GeometryObject, fallback: string = ELEMENT_COLORS.linework): string {
  const explicit = object.color?.toLowerCase();
  if (explicit && !LEGACY_LAYER_COLORS.has(explicit)) return object.color as string;

  switch (object.type) {
    case 'wall': {
      const wallType = String(object.props?.wallType ?? '').toLowerCase();
      if (wallType.includes('external')) return ELEMENT_COLORS.wallExternal;
      if (wallType.includes('structural') || wallType.includes('shear')) return ELEMENT_COLORS.wallStructural;
      if (wallType.includes('existing')) return ELEMENT_COLORS.wallExisting;
      return ELEMENT_COLORS.wall;
    }
    case 'door':
      return ELEMENT_COLORS.door;
    case 'window':
      return ELEMENT_COLORS.window;
    case 'stair':
      return ELEMENT_COLORS.stair;
    case 'column':
      return ELEMENT_COLORS.column;
    case 'beam':
      return ELEMENT_COLORS.beam;
    case 'slab':
      return ELEMENT_COLORS.slab;
    case 'room':
      return ELEMENT_COLORS.room;
    case 'circle':
      return object.label === 'C' ? ELEMENT_COLORS.column : ELEMENT_COLORS.linework;
    case 'rectangle': {
      const category = String(object.category ?? '');
      if (category === 'component') {
        const kind = String(object.props?.componentKind ?? '');
        if (kind === 'toilet' || kind === 'sink') return ELEMENT_COLORS.fixture;
        return ELEMENT_COLORS.furniture;
      }
      return elementColorByDiscipline(object, fallback);
    }
    case 'text':
    case 'note':
      return ELEMENT_COLORS.annotation;
    case 'linear-dimension':
    case 'aligned-dimension':
    case 'angular-dimension':
    case 'radial-dimension':
    case 'diameter-dimension':
    case 'measurement':
      return ELEMENT_COLORS.dimension;
    case 'hatch':
      return ELEMENT_COLORS.hatch;
    default:
      return elementColorByDiscipline(object, fallback);
  }
}

function elementColorByDiscipline(object: GeometryObject, fallback: string): string {
  if (object.discipline === 'electrical') return ELEMENT_COLORS.electrical;
  if (object.discipline === 'plumbing') return ELEMENT_COLORS.plumbing;
  if (object.discipline === 'structural') return ELEMENT_COLORS.structuralLine;
  if (object.discipline === 'annotations' || object.discipline === 'dimensions') return ELEMENT_COLORS.annotation;
  return fallback;
}

