/** The two-line menu glyph from the reference: a long line over a short one. */
export function MenuIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 10" fill="none" aria-hidden className={className} width="16" height="10">
      <path d="M0 2.5h14M0 7.5h9" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  )
}
