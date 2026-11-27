import { ButtonLink } from '../components/Button'
import { Frame, FrameTitle } from '../components/Frame'
import { Nav } from '../components/Nav'
import { useDocumentTitle } from '../lib/useDocumentTitle'

export function NotFound() {
  useDocumentTitle('Page not found')
  return (
    <Frame image="hike" height="page" position="50% 40%" dim={0.3}>
      <Nav />
      <div className="flex flex-1 flex-col items-center justify-center px-5 pb-16 text-center text-white">
        <p className="caps mb-6 text-white/85">Error 404</p>
        <FrameTitle lines={['Lost in the fog']} className="!text-[clamp(2.6rem,1.2rem+4.6vw,5.6rem)]" />
        <p className="mt-6 max-w-md text-[17px] text-white/90">The path you followed does not lead anywhere. The way back down is well marked.</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <ButtonLink to="/" variant="light">
            Back to the hotel
          </ButtonLink>
          <ButtonLink to="/rooms" variant="glass">
            See the rooms
          </ButtonLink>
        </div>
      </div>
    </Frame>
  )
}
