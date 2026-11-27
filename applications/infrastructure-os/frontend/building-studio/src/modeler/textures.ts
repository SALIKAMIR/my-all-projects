// Procedural material textures for the 3D modeler.
//
// These are generated on the client (canvas) so the project stays
// self-contained and no image assets need to be shipped or saved. They are
// screening-quality finishes, not PBR scans: the real material is still the
// construction material selected in the panel above.

export interface TextureSpec {
  id: string;
  name: string;
  category: string;
  /** Suggested base colour when this texture is applied. */
  tint: string;
}

export const TEXTURES: TextureSpec[] = [
  { id: 'wood_plank', name: 'Wood plank', category: 'Timber', tint: '#b08968' },
  { id: 'parquet', name: 'Parquet', category: 'Timber', tint: '#a87954' },
  { id: 'concrete', name: 'Concrete', category: 'Concrete', tint: '#a8a9ad' },
  { id: 'plaster', name: 'Plaster', category: 'Finish', tint: '#f0ece2' },
  { id: 'brick', name: 'Clay brick', category: 'Masonry', tint: '#b86b4a' },
  { id: 'marble', name: 'Marble', category: 'Stone', tint: '#e8e3da' },
  { id: 'ceramic_tile', name: 'Ceramic tile', category: 'Finish', tint: '#e3e0d8' },
  { id: 'fabric', name: 'Fabric', category: 'Soft finish', tint: '#c9b7a3' },
  { id: 'brushed_metal', name: 'Brushed metal', category: 'Metal', tint: '#c8ccd1' },
];

export function textureById(id: string | undefined): TextureSpec | undefined {
  return TEXTURES.find((texture) => texture.id === id);
}
