import { AnimatePresence, motion } from 'motion/react'
import {
  BarChart3,
  Building2,
  CreditCard,
  FileText,
  Handshake,
  Receipt,
  Search,
  Settings,
  UserCheck,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { useSearch } from '../lib/api'
import { cx } from '../lib/cx'
import { money } from '../lib/format'
import { Avatar, CompanyMark } from './ui'

type Item = {
  key: string
  label: string
  detail?: string
  to?: string
  action?: () => void
  icon: React.ReactNode
  category: 'Entities' | 'Navigation' | 'Quick Actions'
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const { data } = useSearch(q)

  useEffect(() => {
    if (!open) {
      setQ('')
      setActive(0)
    }
  }, [open])

  const actionItems: Item[] = useMemo(
    () => [
      {
        key: 'act-new-deal',
        label: 'Create New Opportunity / Deal',
        detail: 'Pipeline accelerator',
        to: '/deals',
        icon: (
          <span className="grid size-6 place-items-center rounded-[5px] border border-blue-500/30 bg-blue-500/15 text-blue-400">
            <Handshake className="size-3.5" />
          </span>
        ),
        category: 'Quick Actions',
      },
      {
        key: 'act-new-lead',
        label: 'Capture New Inbound Lead',
        detail: 'Lead qualification funnel',
        to: '/leads',
        icon: (
          <span className="grid size-6 place-items-center rounded-[5px] border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
            <UserCheck className="size-3.5" />
          </span>
        ),
        category: 'Quick Actions',
      },
      {
        key: 'act-new-invoice',
        label: 'Generate Commercial Invoice',
        detail: 'Lead-to-Cash billing',
        to: '/invoices',
        icon: (
          <span className="grid size-6 place-items-center rounded-[5px] border border-amber-500/30 bg-amber-500/15 text-amber-400">
            <FileText className="size-3.5" />
          </span>
        ),
        category: 'Quick Actions',
      },
      {
        key: 'nav-overview',
        label: 'Revenue Overview & KPIs',
        detail: 'Executive commercial dashboard',
        to: '/',
        icon: <BarChart3 className="size-4 text-blue-400" />,
        category: 'Navigation',
      },
      {
        key: 'nav-forecast',
        label: 'Revenue Forecasting & Pipeline Probability',
        detail: 'Weighted forecast model',
        to: '/forecast',
        icon: <BarChart3 className="size-4 text-emerald-400" />,
        category: 'Navigation',
      },
      {
        key: 'nav-deals',
        label: 'Sales Pipeline (Kanban Board)',
        detail: 'Stage velocity tracking',
        to: '/deals',
        icon: <Handshake className="size-4 text-blue-400" />,
        category: 'Navigation',
      },
      {
        key: 'nav-invoices',
        label: 'Invoices & Receivables',
        detail: 'Accounts receivable & overdue tracking',
        to: '/invoices',
        icon: <FileText className="size-4 text-amber-400" />,
        category: 'Navigation',
      },
      {
        key: 'nav-payments',
        label: 'Payments & Revenue Receipts',
        detail: 'Settled transaction ledger',
        to: '/payments',
        icon: <CreditCard className="size-4 text-emerald-400" />,
        category: 'Navigation',
      },
      {
        key: 'nav-contacts',
        label: 'Contacts Directory',
        detail: 'People & stakeholders',
        to: '/contacts',
        icon: <Users className="size-4 text-slate-400" />,
        category: 'Navigation',
      },
      {
        key: 'nav-companies',
        label: 'Companies & Accounts',
        detail: 'Organizations & pipeline volume',
        to: '/companies',
        icon: <Building2 className="size-4 text-slate-400" />,
        category: 'Navigation',
      },
      {
        key: 'nav-settings',
        label: 'Workspace Settings',
        detail: 'Configuration & environment',
        to: '/settings',
        icon: <Settings className="size-4 text-slate-400" />,
        category: 'Navigation',
      },
    ],
    [],
  )

  const items = useMemo<Item[]>(() => {
    if (!data) return []

    const entityMatches: Item[] = [
      ...data.contacts.map((c) => {
        const contactName = `${c.firstName} ${c.lastName}`.trim()
        return {
          key: `c-${c.id}`,
          label: contactName,
          detail: c.email ?? 'Contact',
          to: `/contacts/${c.id}`,
          icon: <Avatar name={contactName} hue={c.hue} size={22} />,
          category: 'Entities' as const,
        }
      }),
      ...data.companies.map((c) => ({
        key: `co-${c.id}`,
        label: c.name,
        detail: c.domain ?? 'Company Account',
        to: `/companies/${c.id}`,
        icon: <CompanyMark name={c.name} hue={c.hue} size={22} />,
        category: 'Entities' as const,
      })),
      ...data.deals.map((d) => ({
        key: `d-${d.id}`,
        label: d.title,
        detail: `Deal: ${money(d.value)} • Stage: ${d.stage.toUpperCase()}`,
        to: `/deals?deal=${d.id}`,
        icon: (
          <span className="grid size-5.5 place-items-center rounded-[4px] border border-blue-500/30 bg-blue-500/15 text-blue-400">
            <Handshake className="size-3" />
          </span>
        ),
        category: 'Entities' as const,
      })),
      ...(data.leads || []).map((l) => ({
        key: `l-${l.id}`,
        label: `${l.firstName} ${l.lastName}`.trim(),
        detail: `Lead: ${l.company || 'Direct'} • ${l.status.toUpperCase()}`,
        to: `/leads`,
        icon: (
          <span className="grid size-5.5 place-items-center rounded-[4px] border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
            <UserCheck className="size-3" />
          </span>
        ),
        category: 'Entities' as const,
      })),
      ...(data.invoices || []).map((inv) => ({
        key: `inv-${inv.id}`,
        label: `${inv.invoiceNumber} — ${inv.customerName}`,
        detail: `Invoice: ${money(inv.total)} • Due: ${money(inv.balanceDue)}`,
        to: `/invoices/${inv.id}`,
        icon: (
          <span className="grid size-5.5 place-items-center rounded-[4px] border border-amber-500/30 bg-amber-500/15 text-amber-400">
            <FileText className="size-3" />
          </span>
        ),
        category: 'Entities' as const,
      })),
      ...(data.quotations || []).map((q) => ({
        key: `qt-${q.id}`,
        label: `${q.quoteNumber} — ${q.customerName}`,
        detail: `Quote: ${money(q.total)} • ${q.status.toUpperCase()}`,
        to: `/quotations`,
        icon: (
          <span className="grid size-5.5 place-items-center rounded-[4px] border border-purple-500/30 bg-purple-500/15 text-purple-400">
            <Receipt className="size-3" />
          </span>
        ),
        category: 'Entities' as const,
      })),
    ]

    const query = q.toLowerCase().trim()
    const matchingActions = actionItems.filter(
      (a) => a.label.toLowerCase().includes(query) || (a.detail && a.detail.toLowerCase().includes(query)),
    )

    return [...entityMatches, ...matchingActions]
  }, [data, q, actionItems])

  const list = q.trim() ? items : actionItems

  useEffect(() => setActive(0), [q, list.length])

  function go(item: Item) {
    onClose()
    if (item.action) {
      item.action()
    } else if (item.to) {
      navigate(item.to)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-[10vh] backdrop-blur-xs"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            role="dialog"
            aria-label="Universal Search & Command Palette"
            className="w-full max-w-[600px] overflow-hidden rounded-[12px] border border-white/15 bg-[#0E1424] shadow-modal"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
          >
            {/* Search Input Box */}
            <div className="flex h-13 items-center gap-3 border-b border-white/10 px-4 bg-[#141C30]/50">
              <Search className="size-4 text-[#64748B]" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search leads, deals, contacts, invoices, quotes or actions..."
                className="flex-1 bg-transparent text-[13.5px] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none"
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setActive((prev) => (prev + 1) % Math.max(1, list.length))
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setActive((prev) => (prev - 1 + list.length) % Math.max(1, list.length))
                  } else if (e.key === 'Enter' && list[active]) {
                    e.preventDefault()
                    go(list[active])
                  }
                }}
              />
              <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-white/70">ESC</kbd>
            </div>

            {/* Results List */}
            <div className="scrollbar-thin max-h-[380px] overflow-y-auto p-2">
              {list.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-[#64748B]">No matching CRM records or actions found.</div>
              ) : (
                list.map((item, idx) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => go(item)}
                    onMouseEnter={() => setActive(idx)}
                    className={cx(
                      'flex h-11 w-full items-center gap-3 rounded-[6px] px-3 text-left transition-colors cursor-pointer',
                      active === idx ? 'bg-[#141C30] text-white' : 'text-[#94A3B8] hover:bg-white/5',
                    )}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium text-[#F8FAFC]">{item.label}</div>
                      {item.detail && <div className="truncate text-[11px] text-[#64748B]">{item.detail}</div>}
                    </div>
                    <span className="text-[10.5px] font-medium text-[#64748B]">{item.category}</span>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
