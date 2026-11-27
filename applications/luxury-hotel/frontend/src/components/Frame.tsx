import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { useRef, type ReactNode } from 'react'

import { IMAGES, type ImageKey } from '@shared/content'
import { cx } from '../lib/cx'

/**
 * The reference's signature: the photograph twice. Behind, the scene fills
 * the window, softened; in front, the same scene inside a pale glass frame
 * that holds the nav, the headline and the booking bar.
 *
 * `expand` pins the hero and opens the frame to full bleed as you scroll.
 */
export function Frame({
  image,
  children,
  expand = false,
  height = 'full',
  position = '50% 50%',
  zoom = 1.08,
  origin = '50% 100%',
  dim = 0,
  className,
}: {
  image: ImageKey
  children: ReactNode
  expand?: boolean
  height?: 'full' | 'page' | 'short'
  position?: string
  /** Scale of the framed photo; the backdrop stays wide. */
  zoom?: number
  origin?: string
  /** Extra shade over bright photos so white type keeps its contrast (0–1). */
  dim?: number
  className?: string
}) {
  const reduce = useReducedMotion()
  const pin = expand && !reduce
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const p = useTransform(scrollYProgress, [0, 0.7], [0, 1], { clamp: true })
  const inset = useTransform(p, (v) => `calc(var(--frame-y) * ${1 - v}) calc(var(--frame-x) * ${1 - v})`)
  const ring = useTransform(p, [0, 1], [9, 0])
  const scale = useTransform(p, [0, 1], [zoom, 1])
  const img = IMAGES[image]

  const heights = {
    full: 'h-svh min-h-[680px] md:min-h-[760px]',
    page: 'h-[78svh] min-h-[560px] md:min-h-[620px]',
    short: 'h-[56svh] min-h-[460px]',
  }

  return (
    <div ref={ref} className={cx('relative', pin && 'h-[165svh]', className)}>
      <section
        className={cx(
          'relative overflow-hidden bg-[#5d7484] [--frame-x:10px] [--frame-y:10px] md:[--frame-x:63px] md:[--frame-y:96px]',
          height !== 'full' && 'md:[--frame-y:64px]',
          heights[height],
          pin && 'sticky top-0',
        )}
      >
        {/* The window behind the frame: the same scene, softer and a touch darker. */}
        <img src={img.src} alt="" aria-hidden className="absolute inset-0 size-full scale-[1.04] object-cover blur-[1.5px] brightness-[0.86] saturate-[0.7]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(82_104_120/0.32)_0%,rgb(74_92_106/0.18)_45%,rgb(24_32_40/0.42)_100%)]" aria-hidden />

        <motion.div
          className="absolute"
          style={{ inset: pin ? inset : 'var(--frame-y) var(--frame-x)' }}
        >
          <motion.div
            className="absolute inset-0 border border-white/45 bg-[rgb(214_222_228/0.26)] shadow-[var(--shadow-frame)] backdrop-blur-[10px]"
            style={{ padding: pin ? ring : 9 }}
          >
            <div className="relative size-full overflow-hidden bg-[#5d7484]">
              <motion.img
                src={img.src}
                alt={img.alt}
                fetchPriority="high"
                className="absolute inset-0 size-full object-cover saturate-[0.8]"
                style={{ objectPosition: position, scale: pin ? scale : zoom, transformOrigin: origin }}
              />
              <div className="absolute inset-0 bg-[rgb(170_196_214/0.1)]" aria-hidden />
              {/* A soft shade behind the headline so white type holds on pale sky. */}
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_62%_44%_at_50%_35%,rgb(34_52_68/0.5)_0%,rgb(34_52_68/0.36)_38%,rgb(34_52_68/0.12)_72%,transparent_100%)]" aria-hidden />
              {dim > 0 && <div className="absolute inset-0 bg-scrim" style={{ opacity: dim }} aria-hidden />}
              {/* Light at the top for the nav, dusk at the bottom for the bar. */}
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(120_150_170/0.28)_0%,transparent_22%,transparent_62%,rgb(22_26_31/0.28)_82%,rgb(22_26_31/0.72)_100%)]" aria-hidden />
              <div className="relative flex size-full flex-col">{children}</div>
            </div>
          </motion.div>
        </motion.div>
      </section>
    </div>
  )
}

/** The big italic headline of a framed hero, rising in line by line. */
export function FrameTitle({ lines, className, as: Tag = 'h1' }: { lines: string[]; className?: string; as?: 'h1' | 'h2' }) {
  return (
    <Tag className={cx('font-display-italic text-center text-hero text-white [text-shadow:0_2px_30px_rgb(40_60_80/0.18)]', className)}>
      {lines.map((line, i) => (
        <span key={line} className="block animate-rise" style={{ animationDelay: `${180 + i * 140}ms` }}>
          {line}
        </span>
      ))}
    </Tag>
  )
}
