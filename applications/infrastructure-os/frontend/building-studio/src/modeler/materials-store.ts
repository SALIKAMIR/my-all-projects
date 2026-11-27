/**
 * Persistent material rate overrides.
 *
 * Material rates belonged to React component state, so every reload threw the
 * user's Delhi rates away. They now live in localStorage under one versioned
 * key. The sanitizer is pure and used on both read and write, so a corrupt or
 * hand-edited entry can never inject NaN into a BOM.
 */

import { MATERIALS } from './materials';

export const MATERIAL_PRICE_STORAGE_KEY = 'essenziat.materialPrices.v1';

export function defaultMaterialPrices(): Record<string, number> {
  return Object.fromEntries(MATERIALS.map((material) => [material.id, material.priceInr]));
}

/**
 * Keep only finite, non-negative prices for materials that exist in the
 * catalogue. Unknown ids are dropped rather than silently carried forward.
 */
export function sanitizePriceOverrides(input: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (!input || typeof input !== 'object') return result;
  const known = new Set(MATERIALS.map((material) => material.id));
  for (const [id, value] of Object.entries(input as Record<string, unknown>)) {
    if (!known.has(id)) continue;
    const price = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(price) || price < 0) continue;
    result[id] = Math.round(price * 100) / 100;
  }
  return result;
}

export function mergeWithDefaults(overrides: Record<string, number>): Record<string, number> {
  return { ...defaultMaterialPrices(), ...sanitizePriceOverrides(overrides) };
}

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadMaterialPrices(): Record<string, number> {
  const store = storage();
  if (!store) return defaultMaterialPrices();
  try {
    const raw = store.getItem(MATERIAL_PRICE_STORAGE_KEY);
    if (!raw) return defaultMaterialPrices();
    return mergeWithDefaults(JSON.parse(raw));
  } catch {
    return defaultMaterialPrices();
  }
}

/** Returns false when the write failed (quota, private mode) so the UI can say so. */
export function saveMaterialPrices(prices: Record<string, number>): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(MATERIAL_PRICE_STORAGE_KEY, JSON.stringify(sanitizePriceOverrides(prices)));
    return true;
  } catch {
    return false;
  }
}

/** The subset that actually differs from the catalogue, for compact storage. */
export function changedPrices(prices: Record<string, number>): Record<string, number> {
  const changed: Record<string, number> = {};
  for (const material of MATERIALS) {
    const value = prices[material.id];
    if (Number.isFinite(value) && value !== material.priceInr) changed[material.id] = value;
  }
  return changed;
}
