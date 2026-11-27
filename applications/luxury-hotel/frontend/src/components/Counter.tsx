import { useInView, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

/**
 * Counts a numeric value up when it scrolls into view. Non-numeric strings
 * render untouched, so "1,850" and "24 km" both work.
 */
export function Counter({ value, className, duration = 1500 }: { value: string; className?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '0px 0px -50px 0px' })
  const reduce = useReducedMotion()
  const match = String(value).match(/^([^\d]*)([\d.,]+)(.*)$/)
  const target = match ? Number(match[2].replace(/,/g, '')) : 0
  const decimals = match && match[2].includes('.') ? match[2].split('.')[1].length : 0
  const [n, setN] = useState(0)

  useEffect(() => {
    if (!match) return
    if (!inView) return
    if (reduce) {
      setN(target)
      return
    }
    let raf = 0
    const start = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration)
      setN(target * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [inView, target, duration, reduce])

  if (!match) return <span className={className}>{value}</span>

  return (
    <span ref={ref} className={className}>
      {match[1]}
      {n.toLocaleString('en-GB', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {match[3]}
    </span>
  )
}
