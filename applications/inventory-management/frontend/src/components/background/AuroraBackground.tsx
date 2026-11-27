/**
 * Ambient three-field atmosphere: Electric Violet (upper-left),
 * Deep Teal (upper-right), Soft Rose (lower-right) over Midnight Indigo.
 * Purely decorative and fixed to the viewport.
 */
export default function AuroraBackground() {
  return (
    <div className="aurora" aria-hidden="true">
      <div className="aurora__bloom" />
      <div className="aurora__grain" />
      <div className="aurora__vignette" />
    </div>
  );
}
