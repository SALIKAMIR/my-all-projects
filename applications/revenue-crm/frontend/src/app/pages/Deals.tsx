import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useQueryClient } from '@tanstack/react-query'
import {
  Calendar,
  FileText,
  Handshake,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { DealForm } from '../components/forms'
import { AIDealAssistant } from '../components/AIDealAssistant'
import { ActivityFeed, FilesPanel, NoteComposer } from '../components/records'
import { Avatar, Badge, Button, Card, CompanyMark, ConfirmDialog, Drawer, EmptyState, PageHeader, Skeleton } from '../components/ui'
import { api, useApiMutation, useDeal, useDeals } from '../lib/api'
import { cx } from '../lib/cx'
import { money, shortDate } from '../lib/format'
import { DEAL_STAGES, type Deal, type DealStage } from '@shared/types'

export const STAGE_PROBABILITIES: Record<DealStage, number> = {
  lead: 10,
  qualified: 35,
  proposal: 60,
  negotiation: 80,
  won: 100,
  lost: 0,
}

const stageConfig: Record<
  DealStage,
  { dot: string; text: string; border: string; bg: string }
> = {
  lead: {
    dot: 'bg-slate-400',
    text: 'text-slate-400',
    border: 'border-white/10',
    bg: 'bg-white/[0.02]',
  },
  qualified: {
    dot: 'bg-indigo-400',
    text: 'text-indigo-400',
    border: 'border-indigo-500/20',
    bg: 'bg-indigo-500/[0.03]',
  },
  proposal: {
    dot: 'bg-blue-400',
    text: 'text-blue-400',
    border: 'border-blue-500/20',
    bg: 'bg-blue-500/[0.03]',
  },
  negotiation: {
    dot: 'bg-purple-400',
    text: 'text-purple-400',
    border: 'border-purple-500/20',
    bg: 'bg-purple-500/[0.03]',
  },
  won: {
    dot: 'bg-emerald-400',
    text: 'text-emerald-400',
    border: 'border-emerald-500/20',
    bg: 'bg-emerald-500/[0.03]',
  },
  lost: {
    dot: 'bg-red-400',
    text: 'text-red-400',
    border: 'border-red-500/20',
    bg: 'bg-red-500/[0.03]',
  },
}

export function Deals() {
  const { data, isLoading } = useDeals()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState<'board' | 'list'>('board')
  const [creating, setCreating] = useState<DealStage | null>(null)
  const selected = params.get('deal')

  const items = data?.items ?? []
  const open = items.filter((d) => !['won', 'lost'].includes(d.stage))
  const weightedPipeline = open.reduce((sum, d) => sum + d.value * (STAGE_PROBABILITIES[d.stage] / 100), 0)

  return (
    <div className="flex h-full flex-col">
      <div className="mx-auto w-full max-w-[1440px] px-5 pt-5 sm:px-7 sm:pt-6">
        <PageHeader
          title="Sales Pipeline & Opportunity Operations"
          subtitle={
            data ? (
              <span className="flex flex-wrap items-center gap-3">
                <span className="text-white font-semibold">{money(open.reduce((s, d) => s + d.value, 0))} active</span>
                <span className="text-[#64748B]">({open.length} opportunities)</span>
                <span className="text-[#64748B]">•</span>
                <span className="text-blue-400 font-semibold flex items-center gap-1">
                  <Sparkles className="size-3.5" />
                  Weighted: {money(weightedPipeline)}
                </span>
              </span>
            ) : undefined
          }
          actions={
            <div className="flex items-center gap-2">
              <div className="grid h-8 grid-cols-2 rounded-[6px] border border-white/10 bg-[#0E1424] p-0.5 shadow-subtle">
                {(
                  [
                    ['board', LayoutGrid, 'Kanban Board'],
                    ['list', List, 'List View'],
                  ] as const
                ).map(([key, Icon, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={label}
                    aria-pressed={view === key}
                    onClick={() => setView(key)}
                    className={cx(
                      'grid w-8 place-items-center rounded-[4px] transition-all cursor-pointer',
                      view === key
                        ? 'bg-[#2563EB] text-white shadow-subtle'
                        : 'text-[#94A3B8] hover:text-white',
                    )}
                  >
                    <Icon className="size-3.5" />
                  </button>
                ))}
              </div>
              <Button variant="primary" size="sm" onClick={() => setCreating('lead')}>
                <Plus className="size-3.5" />
                New Opportunity
              </Button>
            </div>
          }
        />
      </div>

      <div className="flex-1 overflow-hidden">
        {isLoading ? (
          <div className="mx-auto grid max-w-[1440px] grid-cols-6 gap-3.5 px-5 pt-6 sm:px-7">
            {DEAL_STAGES.map((s) => (
              <Skeleton key={s.key} className="h-[480px] rounded-[8px]" />
            ))}
          </div>
        ) : view === 'board' ? (
          <BoardView deals={items} onOpen={(id) => setParams({ deal: id })} onNew={(stage) => setCreating(stage)} />
        ) : (
          <ListView deals={items} onOpen={(id) => setParams({ deal: id })} />
        )}
      </div>

      <DealDrawer id={selected} onClose={() => setParams({})} />
      <DealForm open={Boolean(creating)} defaults={{ stage: (creating as DealStage) ?? 'lead' }} onClose={() => setCreating(null)} />
    </div>
  )
}

function BoardView({
  deals,
  onOpen,
  onNew,
}: {
  deals: Deal[]
  onOpen: (id: string) => void
  onNew: (stage: DealStage) => void
}) {
  const qc = useQueryClient()
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const move = useApiMutation(
    (input: { id: string; stage: DealStage; position: number }) =>
      api<{ deal: Deal }>(`/deals/${input.id}`, { method: 'PATCH', json: { stage: input.stage, position: input.position } }),
    ['deals', 'overview'],
  )

  const activeDeal = useMemo(() => deals.find((d) => d.id === activeId) ?? null, [deals, activeId])

  const byStage = useMemo(() => {
    const map = new Map<DealStage, Deal[]>()
    DEAL_STAGES.forEach((s) => map.set(s.key, []))
    deals.forEach((d) => map.get(d.stage)?.push(d))
    DEAL_STAGES.forEach((s) => map.get(s.key)?.sort((a, b) => a.position - b.position))
    return map
  }, [deals])

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id))
  }

  function onDragOver(e: DragOverEvent) {
    const { active, over } = e
    if (!over) return
    const activeStage = deals.find((d) => d.id === active.id)?.stage
    let targetStage: DealStage | null = null

    if (DEAL_STAGES.some((s) => s.key === over.id)) {
      targetStage = over.id as DealStage
    } else {
      targetStage = deals.find((d) => d.id === over.id)?.stage ?? null
    }

    if (activeStage && targetStage && activeStage !== targetStage) {
      qc.setQueryData<{ items: Deal[] }>(['deals', ''], (prev) => {
        if (!prev) return prev
        return {
          ...prev,
          items: prev.items.map((d) => (d.id === active.id ? { ...d, stage: targetStage! } : d)),
        }
      })
    }
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e
    setActiveId(null)
    if (!over) return

    const deal = deals.find((d) => d.id === active.id)
    if (!deal) return

    let targetStage: DealStage = deal.stage
    let targetPosition = deal.position

    if (DEAL_STAGES.some((s) => s.key === over.id)) {
      targetStage = over.id as DealStage
      const list = byStage.get(targetStage) ?? []
      targetPosition = list.length ? list[list.length - 1].position + 1 : 0
    } else {
      const overDeal = deals.find((d) => d.id === over.id)
      if (overDeal) {
        targetStage = overDeal.stage
        targetPosition = overDeal.position
      }
    }

    move.mutate({ id: deal.id, stage: targetStage, position: targetPosition })
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
    >
      <div className="scrollbar-thin flex h-full gap-3 overflow-x-auto px-5 pb-6 pt-4 sm:px-7">
        {DEAL_STAGES.map((s) => (
          <BoardColumn
            key={s.key}
            stage={s.key}
            label={s.label}
            probability={STAGE_PROBABILITIES[s.key]}
            deals={byStage.get(s.key) ?? []}
            onOpen={onOpen}
            onNew={() => onNew(s.key)}
          />
        ))}
      </div>
      <DragOverlay>
        {activeDeal && <DealCard deal={activeDeal} onOpen={() => {}} isOverlay />}
      </DragOverlay>
    </DndContext>
  )
}

function BoardColumn({
  stage,
  label,
  probability,
  deals,
  onOpen,
  onNew,
}: {
  stage: DealStage
  label: string
  probability: number
  deals: Deal[]
  onOpen: (id: string) => void
  onNew: () => void
}) {
  const { setNodeRef } = useDroppable({ id: stage })
  const total = deals.reduce((sum, d) => sum + d.value, 0)
  const weighted = total * (probability / 100)
  const cfg = stageConfig[stage]

  return (
    <div
      ref={setNodeRef}
      className={cx(
        'flex w-[260px] shrink-0 flex-col rounded-[8px] border border-white/10 bg-[#0E1424] overflow-hidden',
        cfg.bg,
      )}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between border-b border-white/10 p-3 bg-[#141C30]/50">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cx('size-2 rounded-full shrink-0', cfg.dot)} />
          <span className="truncate text-[12.5px] font-bold text-white uppercase tracking-wider">{label}</span>
          <span className="rounded bg-white/10 px-1.5 py-0.2 text-[10px] font-bold text-[#94A3B8]">
            {deals.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onNew}
          className="text-[#64748B] hover:text-white transition-colors cursor-pointer"
          title="Add deal to stage"
        >
          <Plus className="size-4" />
        </button>
      </div>

      {/* Subtotal metrics */}
      <div className="flex items-center justify-between border-b border-white/5 px-3 py-1.5 text-[11px] bg-[#0E1424]/80">
        <span className="font-semibold text-white tabular-nums">{money(total)}</span>
        <span className="text-[#64748B]">
          {probability}% prob. ({money(Math.round(weighted))})
        </span>
      </div>

      {/* Cards Scrollable Area */}
      <div className="scrollbar-thin flex-1 space-y-2.5 overflow-y-auto p-2">
        <SortableContext items={deals.map((d) => d.id)} strategy={verticalListSortingStrategy}>
          {deals.map((deal) => (
            <SortableDealCard key={deal.id} deal={deal} onOpen={onOpen} />
          ))}
        </SortableContext>
        {deals.length === 0 && (
          <div className="py-10 text-center text-[12px] text-[#64748B]">No deals in {label}</div>
        )}
      </div>
    </div>
  )
}

function SortableDealCard({ deal, onOpen }: { deal: Deal; onOpen: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <DealCard deal={deal} onOpen={onOpen} />
    </div>
  )
}

function DealCard({ deal, onOpen, isOverlay }: { deal: Deal; onOpen: (id: string) => void; isOverlay?: boolean }) {
  return (
    <article
      onClick={() => onOpen(deal.id)}
      className={cx(
        'group relative rounded-[6px] border border-white/10 bg-[#141C30] p-3 text-left transition-all hover:border-white/25 cursor-pointer shadow-subtle',
        isOverlay && 'rotate-1 scale-102 border-blue-500/50 shadow-modal',
      )}
    >
      <h3 className="truncate text-[13px] font-semibold text-white group-hover:text-blue-400 transition-colors">
        {deal.title}
      </h3>

      {deal.companyName && (
        <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-[#94A3B8]">
          <CompanyMark name={deal.companyName} hue={220} size={16} />
          <span className="truncate">{deal.companyName}</span>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-white/5 pt-2 text-[12px]">
        <span className="font-bold tabular-nums text-white">{money(deal.value)}</span>
        <div className="flex items-center gap-1.5">
          {deal.closeDate && (
            <span className="text-[10.5px] text-[#64748B] flex items-center gap-1">
              <Calendar className="size-3" />
              {shortDate(deal.closeDate)}
            </span>
          )}
          {deal.contactName && <Avatar name={deal.contactName} hue={deal.contactHue ?? 220} size={20} />}
        </div>
      </div>
    </article>
  )
}

function ListView({ deals, onOpen }: { deals: Deal[]; onOpen: (id: string) => void }) {
  const sorted = [...deals].sort((a, b) => b.updatedAt - a.updatedAt)
  return (
    <div className="mx-auto mt-5 w-full max-w-[1440px] px-5 pb-8 sm:px-7">
      <Card className="overflow-hidden">
        <table className="w-full table-fixed text-left text-[13px]">
          <thead>
            <tr className="border-b border-white/10 bg-[#141C30] text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
              <th className="w-[30%] px-4 py-3">Opportunity Title</th>
              <th className="hidden w-[22%] px-4 py-3 md:table-cell">Account</th>
              <th className="w-[18%] px-4 py-3">Stage</th>
              <th className="w-[15%] px-4 py-3 text-right">Deal Value</th>
              <th className="hidden w-[15%] px-4 py-3 text-right sm:table-cell">Est. Close</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {sorted.map((d) => (
              <tr
                key={d.id}
                onClick={() => onOpen(d.id)}
                className="hover:bg-white/5 cursor-pointer transition-colors"
              >
                <td className="truncate px-4 py-3 font-semibold text-white hover:text-blue-400">{d.title}</td>
                <td className="hidden truncate px-4 py-3 text-[#94A3B8] md:table-cell">{d.companyName ?? '—'}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-2 text-white">
                    <span className={cx('size-2 rounded-full', stageConfig[d.stage].dot)} />
                    <span className="font-medium">{DEAL_STAGES.find((s) => s.key === d.stage)?.label}</span>
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-bold tabular-nums text-white">{money(d.value)}</td>
                <td className="hidden px-4 py-3 text-right tabular-nums text-[#94A3B8] sm:table-cell">
                  {d.closeDate ? shortDate(d.closeDate) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {deals.length === 0 && (
          <EmptyState icon={<Handshake />} title="No deals yet" description="Add your first deal to begin tracking pipeline progress." />
        )}
      </Card>
    </div>
  )
}

function DealDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data } = useDeal(id)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const setStage = useApiMutation(
    (stage: DealStage) => api(`/deals/${id}`, { method: 'PATCH', json: { stage } }),
    ['deals', 'deal', 'overview', 'contact', 'company'],
  )
  const remove = useApiMutation(
    () => api(`/deals/${id}`, { method: 'DELETE' }),
    ['deals', 'overview', 'contact', 'company'],
    {
      onSuccess: () => {
        setDeleting(false)
        onClose()
      },
    },
  )
  const deal = data?.deal

  return (
    <>
      <Drawer
        open={Boolean(id)}
        onClose={onClose}
        title={deal?.title ?? 'Opportunity'}
        header={
          deal && (
            <div className="flex items-center gap-2.5">
              <Badge tone={deal.stage === 'won' ? 'success' : deal.stage === 'lost' ? 'danger' : 'accent'}>
                {DEAL_STAGES.find((s) => s.key === deal.stage)?.label} ({STAGE_PROBABILITIES[deal.stage]}%)
              </Badge>
              <span className="text-[14px] font-bold tabular-nums text-white">{money(deal.value)}</span>
              <div className="ml-auto flex items-center gap-1">
                <Button variant="ghost" size="icon-sm" aria-label="Edit deal" onClick={() => setEditing(true)}>
                  <Pencil className="size-3.5" />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label="Delete deal" onClick={() => setDeleting(true)}>
                  <Trash2 className="size-3.5 text-red-400" />
                </Button>
              </div>
            </div>
          )
        }
      >
        {deal && (
          <div className="flex flex-col gap-5 p-5">
            <div>
              <h2 className="text-[20px] font-bold tracking-tight text-white">{deal.title}</h2>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
                {deal.companyName && (
                  <Link to={`/companies/${deal.companyId}`} className="inline-flex items-center gap-2 text-white hover:text-blue-400">
                    <CompanyMark name={deal.companyName} hue={220} size={22} />
                    <span className="font-semibold">{deal.companyName}</span>
                  </Link>
                )}
                {deal.contactName && (
                  <Link to={`/contacts/${deal.contactId}`} className="inline-flex items-center gap-2 text-white hover:text-blue-400">
                    <Avatar name={deal.contactName} hue={deal.contactHue ?? 220} size={22} />
                    <span className="font-semibold">{deal.contactName}</span>
                  </Link>
                )}
                {deal.closeDate && (
                  <span className="inline-flex items-center gap-1.5 text-[#94A3B8]">
                    <Calendar className="size-3.5" />
                    Est. {shortDate(deal.closeDate)}
                  </span>
                )}
              </div>
            </div>

            {/* Stage Selector Bar with Probabilities */}
            <div className="rounded-[8px] border border-white/10 bg-[#141C30] p-3 space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">Stage Transition</label>
              <div className="grid grid-cols-6 gap-1">
                {DEAL_STAGES.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setStage.mutate(s.key)}
                    className={cx(
                      'flex flex-col items-center justify-center rounded-[5px] py-1.5 text-[11px] font-semibold transition-all cursor-pointer',
                      deal.stage === s.key
                        ? 'bg-[#2563EB] text-white shadow-subtle'
                        : 'text-[#94A3B8] hover:bg-white/5 hover:text-white',
                    )}
                  >
                    <span>{s.label}</span>
                    <span className="text-[9.5px] opacity-75">{STAGE_PROBABILITIES[s.key]}%</span>
                  </button>
                ))}
              </div>
            </div>

            {/* AI Deal Assistant */}
            <AIDealAssistant deal={deal} />

            {/* Invoices linked to this deal */}
            {data?.invoices && data.invoices.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13px] font-bold text-white flex items-center gap-1.5">
                    <FileText className="size-3.5 text-amber-400" /> Linked Invoices
                  </h3>
                  <Link to="/invoices" className="text-[11.5px] text-blue-400 hover:underline">
                    View Invoices
                  </Link>
                </div>
                <div className="divide-y divide-white/5 rounded-[6px] border border-white/10 bg-[#141C30]">
                  {data.invoices.map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between p-2.5 text-[12px]">
                      <div>
                        <span className="font-semibold text-white">{inv.invoiceNumber}</span>
                        <span className="text-[#64748B] block text-[11px]">Due {inv.dueDate}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-white tabular-nums">{money(inv.total)}</span>
                        <Badge tone={inv.status === 'paid' ? 'success' : 'warning'} className="ml-2">
                          {inv.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <NoteComposer dealId={deal.id} />
            <div>
              <h3 className="text-[13px] font-bold text-white mb-2">Opportunity Timeline</h3>
              <ActivityFeed items={data?.activities ?? []} />
            </div>
            <FilesPanel files={data?.files ?? []} target={{ dealId: deal.id }} />
          </div>
        )}
      </Drawer>
      <DealForm open={editing} initial={deal} onClose={() => setEditing(false)} />
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate(undefined)}
        loading={remove.isPending}
        title="Delete this opportunity?"
        description="All stage history, notes, and activity logs linked to this deal will be purged."
      />
    </>
  )
}
