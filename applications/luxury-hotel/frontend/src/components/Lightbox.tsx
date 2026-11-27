import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { IMAGES, type ImageKey } from '@shared/content'
import { cx } from '../lib/cx'
import { IconButton } from './Button'
import { useFocusTrap } from './Modal'

/** Full-screen photo viewer: arrows, ←/→ keys, thumbnails, Esc to close, focus trapped. */
export function Lightbox({
  photos,
  index,
  onClose,
  onIndex,
  title,
}: {
  photos: ImageKey[]
  index: number | null
  onClose: () => void
  onIndex: (i: number) => void
  title: string
}) {
  return createPortal(
    <AnimatePresence>{index !== null && <LightboxPanel {...{ photos, index, onClose, onIndex, title }} />}</AnimatePresence>,
    document.body,
  )
}

function LightboxPanel({ photos, index, onClose, onIndex, title }: { photos: ImageKey[]; index: number; onClose: () => void; onIndex: (i: number) => void; title: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [dir, setDir] = useState(1)
  useFocusTrap(true, ref, onClose)

  const go = (d: number) => {
    setDir(d)
    onIndex((index + d + photos.length) % photos.length)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const photo = IMAGES[photos[index]]

  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={`${title} photos`}
      tabIndex={-1}
      className="on-dark fixed inset-0 z-[85] flex flex-col bg-scrim/[0.97] text-white focus:outline-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      <div className="flex items-center justify-between gap-4 px-4 py-3 md:px-8 md:py-5">
        <p className="min-w-0 truncate text-sm text-white/80">
          <span className="font-display text-lg text-white">{title}</span>
          <span className="ml-3 tabular-nums" aria-live="polite">
            {index + 1} / {photos.length}
          </span>
        </p>
        <IconButton aria-label="Close photos" tone="ink" onClick={onClose} data-autofocus>
          <X className="size-5" strokeWidth={1.5} />
        </IconButton>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 md:px-20">
        <div className="relative size-full overflow-hidden">
          <AnimatePresence initial={false} custom={dir} mode="popLayout">
            <motion.img
              key={photos[index]}
              src={photo.src}
              alt={photo.alt}
              custom={dir}
              initial={{ opacity: 0, x: dir * 60 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -60 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 m-auto max-h-full max-w-full object-contain"
              draggable={false}
            />
          </AnimatePresence>
        </div>
        <IconButton aria-label="Previous photo" tone="ink" onClick={() => go(-1)} className="absolute top-1/2 left-2 -translate-y-1/2 md:left-6">
          <ChevronLeft className="size-5" strokeWidth={1.5} />
        </IconButton>
        <IconButton aria-label="Next photo" tone="ink" onClick={() => go(1)} className="absolute top-1/2 right-2 -translate-y-1/2 md:right-6">
          <ChevronRight className="size-5" strokeWidth={1.5} />
        </IconButton>
      </div>

      <p className="px-4 pt-4 text-center text-sm text-white/75">{photo.alt}</p>

      <ul className="no-scrollbar mx-auto flex max-w-full gap-2 overflow-x-auto px-4 py-4 md:py-6">
        {photos.map((p, i) => (
          <li key={`${p}-${i}`} className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setDir(i > index ? 1 : -1)
                onIndex(i)
              }}
              aria-label={`Photo ${i + 1}: ${IMAGES[p].alt}`}
              aria-current={i === index || undefined}
              className={cx(
                'block h-14 w-20 overflow-hidden rounded-[var(--radius-xs)] transition-opacity md:h-16 md:w-24',
                i === index ? 'opacity-100 ring-2 ring-white' : 'opacity-50 hover:opacity-90',
              )}
            >
              <img src={IMAGES[p].src} alt="" className="size-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
    </motion.div>
  )
}
