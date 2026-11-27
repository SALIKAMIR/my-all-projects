import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Filter,
  Mail,
  MessageSquare,
  Paperclip,
  Phone,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { motion } from 'motion/react'

import { api, uploadFile, useApiMutation, useMe } from '../lib/api'
import { cx } from '../lib/cx'
import { fileSize, relativeTime } from '../lib/format'
import { Button, Textarea, useToast } from './ui'
import type { Activity, StoredFile } from '@shared/types'

export const activityIcon: Record<string, React.ReactNode> = {
  note: <MessageSquare className="size-3.5" />,
  call: <Phone className="size-3.5" />,
  email: <Mail className="size-3.5" />,
  meeting: <Calendar className="size-3.5" />,
  stage: <Sparkles className="size-3.5" />,
  file: <FileText className="size-3.5" />,
  created: <CheckCircle2 className="size-3.5" />,
}

const kinds = [
  { key: 'note', label: 'Note', icon: MessageSquare, color: 'text-fg' },
  { key: 'call', label: 'Call', icon: Phone, color: 'text-accent' },
  { key: 'email', label: 'Email', icon: Mail, color: 'text-purple' },
  { key: 'meeting', label: 'Meeting', icon: Calendar, color: 'text-warning' },
] as const

export function NoteComposer({ contactId, dealId }: { contactId?: string; dealId?: string }) {
  const [kind, setKind] = useState<(typeof kinds)[number]['key']>('note')
  const [body, setBody] = useState('')
  const add = useApiMutation(
    (input: { kind: string; body: string }) => api('/activities', { method: 'POST', json: { ...input, contactId, dealId } }),
    ['contact', 'deal', 'company', 'overview', 'contacts'],
    { onSuccess: () => setBody('') },
  )

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (body.trim()) add.mutate({ kind, body })
      }}
      className="rounded-card border border-line-strong bg-plexus/90 p-2.5 shadow-card backdrop-blur-md transition-all focus-within:border-accent focus-within:shadow-[0_0_20px_rgba(0,240,255,0.25)]"
    >
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && body.trim()) add.mutate({ kind, body })
        }}
        placeholder={kind === 'note' ? 'Log notes, interaction summary or next steps...' : `Log details of this ${kind}...`}
        className="min-h-[76px] border-0 bg-transparent px-2 text-[13.5px] placeholder:text-faint focus:ring-0 focus:shadow-none"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 px-1 pt-2">
        <div className="flex gap-1">
          {kinds.map(({ key, label, icon: Icon, color }) => (
            <button
              key={key}
              type="button"
              onClick={() => setKind(key)}
              className={cx(
                'inline-flex h-8 items-center gap-1.5 rounded-tile px-2.5 text-[12.5px] font-semibold transition-all',
                kind === key
                  ? 'border border-accent/40 bg-accent/20 text-accent shadow-[0_0_12px_rgba(0,240,255,0.25)]'
                  : 'text-muted hover:bg-surface-2 hover:text-fg',
              )}
            >
              <Icon className={cx('size-3.5', kind === key ? 'text-accent' : color)} />
              {label}
            </button>
          ))}
        </div>
        <Button variant="primary" size="sm" type="submit" disabled={!body.trim()} loading={add.isPending}>
          Record Activity
        </Button>
      </div>
    </form>
  )
}

export function ActivityFeed({ items, showContact }: { items: Activity[]; showContact?: boolean }) {
  const [filter, setFilter] = useState<string>('all')
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set())
  const remove = useApiMutation((id: string) => api(`/activities/${id}`, { method: 'DELETE' }), ['contact', 'deal', 'company', 'overview'])

  const toggleStatus = (id: string) => {
    setCompletedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const filtered = items.filter((a) => (filter === 'all' ? true : a.kind === filter))

  return (
    <div className="mt-3">
      {/* Activity Filter Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-thin">
        <Filter className="size-3 text-faint mr-1" />
        {['all', 'note', 'call', 'email', 'meeting'].map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cx(
              'rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold uppercase tracking-wider transition-all',
              filter === f
                ? 'border border-accent/40 bg-accent/20 text-accent shadow-[0_0_10px_rgba(0,240,255,0.25)]'
                : 'text-faint hover:text-fg',
            )}
          >
            {f}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-muted">No activities match this filter</p>
      ) : (
        <ol className="relative mt-2 flex flex-col">
          {/* Cyberpunk Glowing Timeline Track */}
          <span
            aria-hidden
            className="absolute bottom-3 left-[15px] top-3 w-0.5 bg-gradient-to-b from-accent/50 via-purple/30 to-line"
          />

          {filtered.map((a, idx) => {
            const isCompleted = completedIds.has(a.id)
            return (
              <motion.li
                key={a.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.04 }}
                className="group relative flex gap-3.5 py-3"
              >
                {/* Node marker with status toggle */}
                <button
                  type="button"
                  title="Click to toggle item status"
                  onClick={() => toggleStatus(a.id)}
                  className={cx(
                    'relative z-10 grid size-8 shrink-0 place-items-center rounded-full border bg-plexus shadow-[0_0_12px_rgba(0,0,0,0.4)] transition-all cursor-pointer',
                    isCompleted
                      ? 'border-success bg-success/20 text-success shadow-[0_0_15px_rgba(0,255,102,0.4)]'
                      : a.kind === 'call'
                      ? 'border-accent/50 text-accent'
                      : a.kind === 'email'
                      ? 'border-purple/50 text-[#d666ff]'
                      : a.kind === 'meeting'
                      ? 'border-warning/50 text-warning'
                      : 'border-line text-muted',
                  )}
                >
                  {isCompleted ? <CheckCircle2 className="size-4" /> : activityIcon[a.kind]}
                </button>

                <div className="min-w-0 flex-1 rounded-control border border-line/60 bg-surface/50 p-3 backdrop-blur-sm transition-all hover:border-line-strong hover:bg-surface/80">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-bold uppercase tracking-wider text-fg">
                      {a.kind === 'stage' ? 'Stage Transition' : a.kind}
                    </span>
                    {showContact && a.contactName && (
                      <Link to={`/contacts/${a.contactId}`} className="truncate text-[12.5px] font-medium text-accent hover:underline">
                        {a.contactName}
                      </Link>
                    )}
                    {isCompleted && (
                      <span className="rounded bg-success/15 px-1.5 py-0.2 text-[10.5px] font-bold text-success border border-success/30">
                        Resolved
                      </span>
                    )}
                    <span className="ml-auto inline-flex items-center gap-1 shrink-0 text-[11.5px] tabular-nums text-faint">
                      <Clock className="size-3" />
                      {relativeTime(a.createdAt)}
                    </span>
                  </div>
                  <p
                    className={cx(
                      'mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-fg/90',
                      isCompleted && 'line-through text-faint',
                    )}
                  >
                    {a.body}
                  </p>
                </div>

                {['note', 'call', 'email', 'meeting'].includes(a.kind) && (
                  <button
                    type="button"
                    aria-label="Delete"
                    onClick={() => remove.mutate(a.id)}
                    className="absolute right-2 top-4 grid size-7 place-items-center rounded-tile text-faint opacity-0 transition-opacity hover:bg-danger/20 hover:text-danger group-hover:opacity-100"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </motion.li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

export function FilesPanel({
  files,
  target,
}: {
  files: StoredFile[]
  target: { contactId?: string; dealId?: string; companyId?: string }
}) {
  const { data: me } = useMe()
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const upload = useApiMutation((file: File) => uploadFile(file, target), ['contact', 'deal', 'company', 'overview'], {
    onSuccess: () => toast('File encrypted and attached', 'success'),
  })
  const remove = useApiMutation((id: string) => api(`/files/${id}`, { method: 'DELETE' }), ['contact', 'deal', 'company'])
  const enabled = me?.capabilities.files

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[13.5px] font-bold text-fg">Attached Documents</h3>
        {enabled ? (
          <>
            <input ref={inputRef} type="file" className="hidden" onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} />
            <Button size="sm" onClick={() => inputRef.current?.click()} loading={upload.isPending}>
              <Paperclip />
              Attach
            </Button>
          </>
        ) : (
          <span className="text-[12px] text-faint">Storage unavailable</span>
        )}
      </div>
      {upload.error && <p className="mt-2 text-[12.5px] text-danger">{upload.error.message}</p>}
      <ul className="mt-2.5 flex flex-col gap-1.5">
        {files.map((f) => (
          <li
            key={f.id}
            className="group flex h-11 items-center gap-3 rounded-control border border-line bg-surface/60 px-3 backdrop-blur-md transition-all hover:border-accent/40 hover:shadow-[0_0_15px_rgba(0,240,255,0.15)]"
          >
            <FileText className="size-4 shrink-0 text-accent" />
            <a href={`/api/files/${f.id}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-[13px] font-medium text-fg hover:text-accent">
              {f.name}
            </a>
            <span className="text-[11.5px] tabular-nums text-faint">{fileSize(f.size)}</span>
            <a
              href={`/api/files/${f.id}?download`}
              aria-label="Download"
              className="grid size-7 place-items-center rounded-tile text-faint hover:bg-surface-2 hover:text-accent"
            >
              <Download className="size-3.5" />
            </a>
            <button
              type="button"
              aria-label="Delete file"
              onClick={() => remove.mutate(f.id)}
              className="grid size-7 place-items-center rounded-tile text-faint hover:bg-danger/20 hover:text-danger"
            >
              <Trash2 className="size-3.5" />
            </button>
          </li>
        ))}
        {files.length === 0 && enabled && <li className="py-4 text-center text-[12.5px] text-faint">No files uploaded yet</li>}
      </ul>
    </div>
  )
}
