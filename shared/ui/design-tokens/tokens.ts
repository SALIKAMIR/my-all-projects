/**
 * ESSENZIAT design tokens.
 *
 * These are the values every application already converged on: a dark-first
 * surface palette, a cyan/violet accent pair and a 4px spacing scale. Applications
 * may override any token; the contract is the CSS custom property names.
 */

export const colorTokens = {
  surfaceBase: 'var(--es-surface-base)',
  surfaceRaised: 'var(--es-surface-raised)',
  surfaceOverlay: 'var(--es-surface-overlay)',
  borderSubtle: 'var(--es-border-subtle)',
  borderStrong: 'var(--es-border-strong)',
  textPrimary: 'var(--es-text-primary)',
  textSecondary: 'var(--es-text-secondary)',
  textMuted: 'var(--es-text-muted)',
  accent: 'var(--es-accent)',
  accentStrong: 'var(--es-accent-strong)',
  positive: 'var(--es-positive)',
  warning: 'var(--es-warning)',
  critical: 'var(--es-critical)',
  info: 'var(--es-info)',
} as const

export const spaceTokens = {
  '2xs': 'var(--es-space-2xs)',
  xs: 'var(--es-space-xs)',
  sm: 'var(--es-space-sm)',
  md: 'var(--es-space-md)',
  lg: 'var(--es-space-lg)',
  xl: 'var(--es-space-xl)',
  '2xl': 'var(--es-space-2xl)',
} as const

export const radiusTokens = {
  sm: 'var(--es-radius-sm)',
  md: 'var(--es-radius-md)',
  lg: 'var(--es-radius-lg)',
  pill: 'var(--es-radius-pill)',
} as const

export const typographyTokens = {
  sans: 'var(--es-font-sans)',
  mono: 'var(--es-font-mono)',
  sizeXs: 'var(--es-font-size-xs)',
  sizeSm: 'var(--es-font-size-sm)',
  sizeMd: 'var(--es-font-size-md)',
  sizeLg: 'var(--es-font-size-lg)',
  sizeXl: 'var(--es-font-size-xl)',
} as const

export const motionTokens = {
  fast: 'var(--es-motion-fast)',
  base: 'var(--es-motion-base)',
  slow: 'var(--es-motion-slow)',
  easing: 'var(--es-motion-easing)',
} as const

export const designTokens = {
  color: colorTokens,
  space: spaceTokens,
  radius: radiusTokens,
  typography: typographyTokens,
  motion: motionTokens,
} as const

export type DesignTokens = typeof designTokens
