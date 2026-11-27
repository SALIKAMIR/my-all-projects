import { Bookmark, BookmarkCheck, Clock } from 'lucide-react'

import type { Experience } from '@shared/content'
import { Button } from './Button'
import { cx } from '../lib/cx'
import { useStays } from '../lib/stays'
import { Photo } from './Photo'
import { useToast } from './Toast'

export function SaveButton({ id, name, className }: { id: string; name: string; className?: string }) {
  const { isSaved, toggleSaved } = useStays()
  const toast = useToast()
  const saved = isSaved(id)
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${name} from my trip` : `Save ${name} to my trip`}
      onClick={() => toast(toggleSaved(id) ? `${name} saved to My stays` : `${name} removed`)}
      className={cx(
        'on-dark glass inline-flex size-11 items-center justify-center rounded-full border border-white/25 text-white transition-colors hover:bg-white/20',
        className,
      )}
    >
      {saved ? <BookmarkCheck className="size-[18px]" strokeWidth={1.5} /> : <Bookmark className="size-[18px]" strokeWidth={1.5} />}
    </button>
  )
}

export function ExperienceCard({ item, className, onBook }: { item: Experience; className?: string; onBook?: (item: Experience) => void }) {
  return (
    <article className={cx('group flex flex-col', className)}>
      <div className="relative">
        <Photo image={item.image} ratio="4/3" zoom className="rounded-[var(--radius-xs)]" />
        <SaveButton id={item.id} name={item.name} className="absolute top-3 right-3" />
      </div>
      <div className="mt-4 flex items-center gap-3 text-sm text-muted">
        <span className="caps text-glacier-deep">{item.season === 'all' ? 'All seasons' : item.season}</span>
        <span aria-hidden>·</span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-3.5" strokeWidth={1.5} aria-hidden />
          {item.duration}
        </span>
      </div>
      <h3 className="mt-2 font-display text-[24px] leading-tight">{item.name}</h3>
      <p className="mt-2 text-[15px] text-muted">{item.description}</p>
      <p className="mt-3 text-[15px]">{item.price}</p>
      {onBook && (
        <div className="mt-4">
          <Button variant="outline" size="sm" onClick={() => onBook(item)} aria-label={`Request ${item.name}`}>
            Request
          </Button>
        </div>
      )}
    </article>
  )
}
