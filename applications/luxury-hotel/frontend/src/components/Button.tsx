import { ArrowRight, LoaderCircle } from 'lucide-react'
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'

import { cx } from '../lib/cx'

export type ButtonVariant = 'solid' | 'outline' | 'ghost' | 'light' | 'glass'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'relative inline-flex select-none items-center justify-center gap-2.5 whitespace-nowrap rounded-[var(--radius-xs)] eyebrow transition-[background-color,color,border-color,transform,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-out-soft)] active:translate-y-px data-[force=pressed]:translate-y-px disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45'

const variants: Record<ButtonVariant, string> = {
  solid: 'bg-ink text-white hover:bg-ink-2 data-[force=hover]:bg-ink-2 active:bg-black data-[force=pressed]:bg-black',
  outline: 'border border-ink/70 text-ink hover:bg-ink hover:text-white data-[force=hover]:bg-ink data-[force=hover]:text-white active:bg-black data-[force=pressed]:bg-black data-[force=pressed]:text-white',
  ghost: 'text-ink hover:bg-frost data-[force=hover]:bg-frost active:bg-line data-[force=pressed]:bg-line',
  light: 'on-dark bg-white text-ink hover:bg-snow data-[force=hover]:bg-snow active:bg-frost data-[force=pressed]:bg-frost',
  glass: 'on-dark glass border border-white/25 text-white hover:bg-white/20 data-[force=hover]:bg-white/20 active:bg-white/30 data-[force=pressed]:bg-white/30',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-10 px-4 !text-[12px]',
  md: 'h-12 px-6',
  lg: 'h-14 px-8',
}

export function buttonClass(variant: ButtonVariant = 'solid', size: ButtonSize = 'md', className?: string) {
  return cx(base, variants[variant], sizes[size], className)
}

type Common = { variant?: ButtonVariant; size?: ButtonSize; icon?: ReactNode; iconRight?: ReactNode; force?: 'hover' | 'focus' | 'pressed' }

export function Button({
  variant = 'solid',
  size = 'md',
  loading = false,
  icon,
  iconRight,
  force,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: Common & ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      type={type}
      data-force={force}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      <span>{children}</span>
      {!loading && iconRight}
    </button>
  )
}

export function ButtonLink({ variant = 'solid', size = 'md', icon, iconRight, force, className, children, ...rest }: Common & LinkProps) {
  return (
    <Link data-force={force} className={buttonClass(variant, size, className)} {...rest}>
      {icon}
      <span>{children}</span>
      {iconRight}
    </Link>
  )
}

const arrowBase =
  'group inline-flex min-h-10 items-center gap-2.5 eyebrow transition-colors duration-[var(--duration-fast)] disabled:pointer-events-none disabled:opacity-45 rounded-[var(--radius-xs)]'
const arrowTones = {
  ink: 'text-ink hover:text-glacier-deep data-[force=hover]:text-glacier-deep',
  light: 'on-dark text-white hover:text-white/75 data-[force=hover]:text-white/75',
}
const arrowIcon = 'size-4 transition-transform duration-[var(--duration-base)] ease-[var(--ease-out-soft)] group-hover:translate-x-1 group-data-[force=hover]:translate-x-1'

/** Uppercase label with a trailing arrow, as in the booking bar and the nav. */
export function ArrowLink({ tone = 'ink', force, className, children, ...rest }: LinkProps & { tone?: keyof typeof arrowTones; force?: Common['force'] }) {
  return (
    <Link data-force={force} className={cx(arrowBase, arrowTones[tone], className)} {...rest}>
      <span>{children}</span>
      <ArrowRight className={arrowIcon} strokeWidth={1.5} aria-hidden />
    </Link>
  )
}

export function ArrowButton({
  tone = 'ink',
  force,
  loading,
  className,
  children,
  type = 'button',
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof arrowTones; force?: Common['force']; loading?: boolean }) {
  return (
    <button type={type} data-force={force} disabled={disabled || loading} aria-busy={loading || undefined} className={cx(arrowBase, arrowTones[tone], className)} {...rest}>
      <span>{children}</span>
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ArrowRight className={arrowIcon} strokeWidth={1.5} aria-hidden />}
    </button>
  )
}

/** Plain external link styled like body text with an underline. */
export function TextLink({ className, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a className={cx('text-glacier-deep underline decoration-glacier-deep/40 underline-offset-4 transition-colors hover:decoration-glacier-deep', className)} {...rest} />
}

/** Square icon-only button. Always pass an aria-label. */
export function IconButton({
  className,
  tone = 'default',
  size = 'md',
  force,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'default' | 'glass' | 'ink'; size?: 'sm' | 'md'; force?: Common['force']; 'aria-label': string }) {
  return (
    <button
      type="button"
      data-force={force}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full transition-[background-color,color,transform] duration-[var(--duration-fast)] active:scale-95 data-[force=pressed]:scale-95 disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' ? 'size-10' : 'size-11',
        tone === 'default' && 'text-ink hover:bg-frost data-[force=hover]:bg-frost',
        tone === 'glass' && 'on-dark glass border border-white/25 text-white hover:bg-white/20 data-[force=hover]:bg-white/20',
        tone === 'ink' && 'bg-ink text-white hover:bg-ink-2 data-[force=hover]:bg-ink-2',
        className,
      )}
      {...rest}
    />
  )
}
