import { cx } from '../lib/cx'

/** A drawn map of the valley: contour lines, the road up from Sion and the hotel. */
export function ValleyMap({ className }: { className?: string }) {
  const contours = Array.from({ length: 9 }, (_, i) => i)
  return (
    <figure className={cx('relative overflow-hidden bg-glacier-soft', className)}>
      <svg viewBox="0 0 600 420" className="block h-auto w-full" role="img" aria-labelledby="map-t">
        <title id="map-t">Map: the road from Sion climbs east up the valley to Montvelle; the hotel is above the village.</title>
        <g fill="none" stroke="#9fb3c0" strokeWidth="1">
          {contours.map((i) => (
            <path
              key={i}
              d={`M${-20 + i * 6} ${410 - i * 22} C ${120 + i * 10} ${360 - i * 30}, ${210 - i * 4} ${300 - i * 22}, ${330 + i * 6} ${250 - i * 18} S ${520 - i * 4} ${130 - i * 6}, ${640} ${90 - i * 8}`}
              opacity={0.35 + i * 0.06}
            />
          ))}
        </g>
        <g fill="none" stroke="#c3d1da" strokeWidth="1">
          {contours.slice(0, 5).map((i) => (
            <ellipse key={i} cx="470" cy="110" rx={30 + i * 22} ry={18 + i * 13} transform="rotate(-18 470 110)" />
          ))}
        </g>
        <path d="M20 392 C 110 370, 150 330, 210 318 S 300 300, 330 268 S 372 214, 398 196" fill="none" stroke="#3d5b70" strokeWidth="2.25" strokeDasharray="1 0" strokeLinecap="round" />
        <path d="M398 196 C 410 186, 416 172, 430 160" fill="none" stroke="#3d5b70" strokeWidth="2.25" strokeDasharray="4 5" strokeLinecap="round" />
        <circle cx="24" cy="390" r="5" fill="#1d252c" />
        <text x="36" y="380" fontFamily="Outfit, sans-serif" fontSize="13" fill="#1d252c">
          Sion · 25 min
        </text>
        <circle cx="398" cy="196" r="4" fill="#55616b" />
        <text x="320" y="222" fontFamily="Outfit, sans-serif" fontSize="12" fill="#3a4650">
          Montvelle
        </text>
        <circle cx="430" cy="160" r="15" fill="#3d5b70" opacity="0.18" />
        <circle cx="430" cy="160" r="7" fill="#3d5b70" />
        <text x="446" y="152" fontFamily="Newsreader, serif" fontStyle="italic" fontSize="20" fill="#1d252c">
          Aurelle Heights
        </text>
        <text x="446" y="170" fontFamily="Outfit, sans-serif" fontSize="11" fill="#3a4650" letterSpacing="1.2">
          1,850 M
        </text>
        <path d="M500 40 l10 -16 l10 16 Z" fill="#fff" stroke="#9fb3c0" />
        <text x="490" y="60" fontFamily="Outfit, sans-serif" fontSize="11" fill="#3a4650">
          Pointe d’Aurelle 3,410 m
        </text>
      </svg>
    </figure>
  )
}
