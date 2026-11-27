import type { ReactNode } from 'react'

import type { ImageKey } from '@shared/content'
import { Frame, FrameTitle } from './Frame'
import { Nav, StickyNav } from './Nav'

/** The framed hero for inner pages: same frame and nav, a shorter photo and the page title. */
export function PageHero({
  image,
  eyebrow,
  title,
  intro,
  height = 'page',
  position,
  children,
}: {
  image: ImageKey
  eyebrow?: string
  title: string[]
  intro?: ReactNode
  height?: 'page' | 'short'
  position?: string
  children?: ReactNode
}) {
  return (
    <>
      <StickyNav after={0.55} />
      <Frame image={image} height={height} position={position} dim={0.34}>
        <Nav />
        <div className="flex flex-1 flex-col items-center justify-center px-5 pb-10 text-center text-white">
          {eyebrow && <p className="caps mb-6 animate-fade-up text-white/85">{eyebrow}</p>}
          <FrameTitle lines={title} className="!text-[clamp(2.6rem,1.2rem+4.6vw,5.6rem)]" />
          {intro && <div className="mt-6 max-w-xl animate-fade-up text-[17px] text-white/90 [animation-delay:400ms]">{intro}</div>}
        </div>
        {children}
      </Frame>
    </>
  )
}
