/**
 * Internal navigation for the Building Studio workspace.
 *
 * These tabs belong to the studio, not to the main application sidebar. The
 * main application only links to `/drawings`; everything below is handled here.
 */
export const ENGINEERING_TABS = [
  { label: '3D Studio', to: '/studio' },
  { label: 'Drawings', to: '/drawings' },
  { label: '2D Design', to: '/design' },
  { label: 'BIM Model', to: '/engineering/model' },
  { label: 'Building Model', to: '/engineering/bim' },
  { label: 'Measurements', to: '/engineering/quantities' },
  { label: 'Components', to: '/engineering/library' },
  { label: 'Model Versions', to: '/engineering/revisions' },
] as const;

export type EngineeringTab = (typeof ENGINEERING_TABS)[number];
