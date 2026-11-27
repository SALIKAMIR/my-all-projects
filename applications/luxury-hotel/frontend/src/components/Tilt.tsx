import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { useRef, type ReactNode } from 'react'

import { cx } from '../lib/cx'

/**
 * Wraps a card in a shallow 3D tilt that follows the pointer, with a soft
 * pool of light tracking the cursor. On touch and reduced-motion it simply
 * renders its children.
 */
export function Tilt({
  children,
  className,
  max = 7,
  glare = true,
}: {
  children: ReactNode
  className?: string
  max?: number
  glare?: boolean
}) {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const rx = useSpring(0, { stiffness: 180, damping: 18, mass: 0.4 })
  const ry = useSpring(0, { stiffness: 180, damping: 18, mass: 0.4 })
  const mx = useMotionValue(50)
  const my = useMotionValue(50)
  const light = useMotionTemplate`radial-gradient(420px circle at ${mx}% ${my}%, rgb(255 255 255 / 0.22), transparent 62%)`

  const move = (e: React.PointerEvent) => {
    if (reduce || e.pointerType === 'touch' || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height
    ry.set((px - 0.5) * max * 2)
    rx.set(-(py - 0.5) * max * 2)
    mx.set(px * 100)
    my.set(py * 100)
  }

  const leave = () => {
    rx.set(0)
    ry.set(0)
    mx.set(50)
    my.set(50)
  }

  return (
    <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={cx('group/tilt relative [perspective:1100px]', className)}>
      <motion.div style={{ rotateX: rx, rotateY: ry, transformStyle: 'preserve-3d' }} className="tilt-card relative size-full">
        {children}
        {glare && <motion.div aria-hidden style={{ background: light }} className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/tilt:opacity-100" />}
      </motion.div>
    </div>
  )
}
