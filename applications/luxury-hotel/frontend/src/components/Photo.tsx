import type { ImgHTMLAttributes } from 'react'

import { IMAGES, type ImageKey } from '@shared/content'
import { cx } from '../lib/cx'

/** A photo from IMAGES in a fixed-ratio frame. `zoom` scales it on parent hover (add `group`). */
export function Photo({
  image,
  ratio = '4/3',
  zoom = false,
  className,
  imgClassName,
  alt,
  ...rest
}: { image: ImageKey; ratio?: string; zoom?: boolean; imgClassName?: string } & Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'>) {
  const p = IMAGES[image]
  return (
    <div className={cx('relative overflow-hidden bg-frost', className)} style={{ aspectRatio: ratio }}>
      <img
        src={p.src}
        alt={alt ?? p.alt}
        loading="lazy"
        decoding="async"
        className={cx(
          'absolute inset-0 size-full object-cover',
          zoom && 'transition-transform duration-[1100ms] ease-[var(--ease-out-soft)] group-hover:scale-[1.04] group-focus-visible:scale-[1.04]',
          imgClassName,
        )}
        {...rest}
      />
    </div>
  )
}
