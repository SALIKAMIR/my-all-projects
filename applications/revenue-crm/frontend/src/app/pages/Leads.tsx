import {
  ArrowRight,
  Download,
  Kanban,
  List,
  Mail,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react'
import { useState } from 'react'

import {
  Badge,
  Button,
  Card,
  Dialog,
  Drawer,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui'
import { api, useApiMutation, useLeads } from '../lib/api'
import { cx } from '../lib/cx'
import { money } from '../lib/format'
import type { Lead } from '@shared/types'

const LEAD_STATUSES = [
  { key: 'new', label: 'New', tone: 'info' as const },
  { key: 'contacted', label: 'Contacted', tone: 'neutral' as const },
  { key: 'qualified', label: 'Qualified', tone: 'accent' as const },
  { key: 'nurturing', label: 'Nurturing', tone: 'purple' as const },
  { key: 'converted', label: 'Converted', tone: 'success' as const },
  { key: 'lost', label: 'Lost', tone: 'danger' as const },
]

export function Leads() {
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table')
  const [page, setPage] = useState(0)
  const pageSize = 20

  const { data, isLoading } = useLeads({
    q: q.trim() || undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    priority: priorityFilter !== 'all' ? priorityFilter : undefined,
    page,
    pageSize,
  })

  const toast = useToast()
  const [creating, setCreating] = useState(false)
  const [convertingLead, setConvertingLead] = useState<Lead | null>(null)
  const [inspectingLead, setInspectingLead] = useState<Lead | null>(null)

  const items = data?.items ?? []
  const total = data?.total ?? 0

  const convertMutation = useApiMutation(
    (leadId: string) => api<{ success: boolean; contactId: string; companyId?: string; dealId?: string }>(`/leads/${leadId}/convert`, { method: 'POST' }),
    ['leads', 'contacts', 'companies', 'deals', 'overview'],
    {
      onSuccess: () => {
        toast('Lead successfully converted! Contact, company, and deal records updated.', 'success')
        setConvertingLead(null)
      },
      onError: (err) => {
        toast(err.message || 'Conversion failed', 'danger')
      },
    },
  )

  const deleteMutation = useApiMutation(
    (leadId: string) => api(`/leads/${leadId}`, { method: 'DELETE' }),
    ['leads', 'overview'],
    {
      onSuccess: () => {
        toast('Lead removed', 'neutral')
        setInspectingLead(null)
      },
    },
  )

  const exportCSV = () => {
    if (items.length === 0) return
    const headers = ['First Name', 'Last Name', 'Company', 'Email', 'Phone', 'Source', 'Priority', 'Status', 'Estimated Value']
    const rows = items.map((l) => [l.firstName, l.lastName, l.company || '', l.email || '', l.phone || '', l.source, l.priority, l.status, l.value])
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.map((x) => `"${x}"`).join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `leads_export_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="mx-auto max-w-[1440px] p-5 lg:p-7 space-y-5">
      <PageHeader
        title="Lead Intelligence & Qualification"
        subtitle="Manage inbound discovery, lead scoring, and automated qualification-to-deal conversion."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={exportCSV}>
              <Download className="size-3.5" />
              Export CSV
            </Button>
            <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
              <Plus className="size-3.5" />
              Create Lead
            </Button>
          </div>
        }
      />

      {/* Filter and Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0E1424] p-3 rounded-[8px] border border-white/10">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#64748B]" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(0)
              }}
              placeholder="Search leads by name, email, company..."
              className="pl-8 h-8 text-[12.5px]"
            />
          </div>

          <div className="w-36">
            <Select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(0)
              }}
              className="h-8 text-[12px]"
            >
              <option value="all">All Statuses</option>
              {LEAD_STATUSES.map((st) => (
                <option key={st.key} value={st.key}>
                  {st.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="w-32">
            <Select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value)
                setPage(0)
              }}
              className="h-8 text-[12px]"
            >
              <option value="all">All Priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-[6px] border border-white/10 bg-[#141C30] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={cx(
              'flex items-center gap-1 rounded-[4px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer',
              viewMode === 'table' ? 'bg-[#2563EB] text-white shadow-subtle' : 'text-[#94A3B8] hover:text-white',
            )}
          >
            <List className="size-3.5" /> Table
          </button>
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={cx(
              'flex items-center gap-1 rounded-[4px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer',
              viewMode === 'kanban' ? 'bg-[#2563EB] text-white shadow-subtle' : 'text-[#94A3B8] hover:text-white',
            )}
          >
            <Kanban className="size-3.5" /> Stages
          </button>
        </div>
      </div>

      {/* Content Area */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={<UserCheck />}
            title="No leads found"
            description="Start capturing prospects from inbound websites, outbound campaigns, or referrals."
            action={
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus className="size-3.5" /> Create Lead
              </Button>
            }
          />
        </Card>
      ) : viewMode === 'table' ? (
        /* TABLE VIEW */
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-white/10 bg-[#141C30] text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3">Lead Name</th>
                  <th className="px-4 py-3">Company & Title</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Est. Value</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {items.map((lead) => {
                  const statusInfo = LEAD_STATUSES.find((s) => s.key === lead.status) ?? { label: lead.status, tone: 'neutral' as const }
                  return (
                    <tr
                      key={lead.id}
                      onClick={() => setInspectingLead(lead)}
                      className="hover:bg-white/5 transition-colors cursor-pointer group"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white group-hover:text-[#3B82F6] transition-colors">
                          {lead.firstName} {lead.lastName}
                        </div>
                        {lead.email && <div className="text-[11px] text-[#64748B]">{lead.email}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#F8FAFC]">{lead.company || '—'}</div>
                        {lead.title && <div className="text-[11px] text-[#64748B]">{lead.title}</div>}
                      </td>
                      <td className="px-4 py-3 text-[#94A3B8]">{lead.source}</td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={lead.priority === 'high' ? 'danger' : lead.priority === 'medium' ? 'warning' : 'neutral'}
                        >
                          {lead.priority.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-white">
                        {lead.value > 0 ? money(lead.value) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        {lead.status !== 'converted' ? (
                          <Button
                            size="xs"
                            variant="primary"
                            onClick={() => setConvertingLead(lead)}
                            title="Convert to Contact & Deal"
                          >
                            Convert <ArrowRight className="size-3" />
                          </Button>
                        ) : (
                          <span className="text-[11px] font-semibold text-[#10B981]">Converted ✓</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} />
        </Card>
      ) : (
        /* KANBAN STAGE VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {(['new', 'contacted', 'qualified', 'nurturing'] as const).map((stageKey) => {
            const stageLeads = items.filter((l) => l.status === stageKey)
            const stageSum = stageLeads.reduce((acc, curr) => acc + (curr.value || 0), 0)
            return (
              <div key={stageKey} className="flex flex-col rounded-[8px] border border-white/10 bg-[#0E1424] overflow-hidden">
                <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5 bg-[#141C30]/50">
                  <span className="text-[12px] font-bold text-white uppercase tracking-wider">{stageKey}</span>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                    <span>{stageLeads.length}</span>
                    <span>•</span>
                    <span className="font-semibold text-white tabular-nums">{money(stageSum)}</span>
                  </div>
                </div>

                <div className="p-2 space-y-2 flex-1 overflow-y-auto max-h-[600px] scrollbar-thin">
                  {stageLeads.map((lead) => (
                    <div
                      key={lead.id}
                      onClick={() => setInspectingLead(lead)}
                      className="rounded-[6px] border border-white/10 bg-[#141C30] p-3 hover:border-white/20 transition-all cursor-pointer space-y-2 shadow-subtle"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-[13px] text-white">
                          {lead.firstName} {lead.lastName}
                        </span>
                        <Badge tone={lead.priority === 'high' ? 'danger' : 'neutral'}>{lead.priority}</Badge>
                      </div>
                      {lead.company && <div className="text-[11.5px] text-[#94A3B8]">{lead.company}</div>}
                      <div className="flex items-center justify-between pt-1 border-t border-white/5 text-[11.5px]">
                        <span className="text-[#64748B]">{lead.source}</span>
                        <span className="font-bold text-white tabular-nums">{money(lead.value)}</span>
                      </div>
                    </div>
                  ))}
                  {stageLeads.length === 0 && (
                    <div className="p-6 text-center text-[12px] text-[#64748B]">No leads in this stage</div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* CREATE LEAD DIALOG */}
      <CreateLeadDialog open={creating} onClose={() => setCreating(false)} />

      {/* CONVERT LEAD CONFIRMATION DIALOG */}
      {convertingLead && (
        <Dialog
          open={Boolean(convertingLead)}
          onClose={() => setConvertingLead(null)}
          title="Convert Lead to Account & Opportunity"
          description={`Convert ${convertingLead.firstName} ${convertingLead.lastName} into permanent commercial records.`}
          width={480}
          footer={
            <div className="flex items-center gap-2">
              <Button onClick={() => setConvertingLead(null)}>Cancel</Button>
              <Button
                variant="primary"
                loading={convertMutation.isPending}
                onClick={() => convertMutation.mutate(convertingLead.id)}
              >
                Confirm Conversion
              </Button>
            </div>
          }
        >
          <div className="space-y-3 text-[13px] text-[#CBD5E1]">
            <p>
              Lead conversion automatically checks for existing customer records to prevent duplicates and links:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-[#94A3B8]">
              <li>
                <strong className="text-white">Account:</strong>{' '}
                {convertingLead.company ? `Links to or creates company "${convertingLead.company}"` : 'No company specified'}
              </li>
              <li>
                <strong className="text-white">Contact:</strong> Creates contact record for {convertingLead.firstName}{' '}
                {convertingLead.lastName} ({convertingLead.email || 'no email'})
              </li>
              <li>
                <strong className="text-white">Deal:</strong>{' '}
                {convertingLead.value > 0
                  ? `Creates qualified pipeline opportunity worth ${money(convertingLead.value)}`
                  : 'No initial deal value'}
              </li>
            </ul>
          </div>
        </Dialog>
      )}

      {/* LEAD DETAIL DRAWER */}
      {inspectingLead && (
        <Drawer
          open={Boolean(inspectingLead)}
          onClose={() => setInspectingLead(null)}
          title={`${inspectingLead.firstName} ${inspectingLead.lastName}`}
          width={500}
        >
          <div className="p-5 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[17px] font-bold text-white">
                  {inspectingLead.firstName} {inspectingLead.lastName}
                </h3>
                <p className="text-[12.5px] text-[#94A3B8]">{inspectingLead.title || 'Prospect Lead'}</p>
              </div>
              <Badge tone={inspectingLead.status === 'converted' ? 'success' : 'accent'}>
                {inspectingLead.status.toUpperCase()}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-[8px] border border-white/10 bg-[#141C30]/50 text-[12.5px]">
              <div>
                <span className="text-[#64748B] block text-[11px]">Estimated Value</span>
                <span className="font-bold text-white text-[15px] tabular-nums">{money(inspectingLead.value)}</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[11px]">Lead Source</span>
                <span className="font-semibold text-white">{inspectingLead.source}</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[11px]">Company Account</span>
                <span className="font-semibold text-white">{inspectingLead.company || '—'}</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[11px]">Priority</span>
                <span className="font-semibold text-white capitalize">{inspectingLead.priority}</span>
              </div>
            </div>

            <div className="space-y-2 text-[13px]">
              {inspectingLead.email && (
                <div className="flex items-center gap-2 text-[#CBD5E1]">
                  <Mail className="size-4 text-[#64748B]" /> {inspectingLead.email}
                </div>
              )}
              {inspectingLead.phone && (
                <div className="flex items-center gap-2 text-[#CBD5E1]">
                  <Phone className="size-4 text-[#64748B]" /> {inspectingLead.phone}
                </div>
              )}
            </div>

            {inspectingLead.notes && (
              <div className="space-y-1">
                <span className="text-[11.5px] font-bold uppercase tracking-wider text-[#64748B]">Notes</span>
                <p className="text-[12.5px] text-[#CBD5E1] bg-[#141C30] p-3 rounded-[6px] border border-white/5">
                  {inspectingLead.notes}
                </p>
              </div>
            )}

            <div className="pt-4 border-t border-white/10 flex items-center justify-between">
              <Button
                variant="danger"
                size="sm"
                onClick={() => deleteMutation.mutate(inspectingLead.id)}
                loading={deleteMutation.isPending}
              >
                <Trash2 className="size-3.5" /> Delete Lead
              </Button>

              {inspectingLead.status !== 'converted' && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setConvertingLead(inspectingLead)
                    setInspectingLead(null)
                  }}
                >
                  Convert Lead &rarr;
                </Button>
              )}
            </div>
          </div>
        </Drawer>
      )}
    </div>
  )
}

function CreateLeadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    company: '',
    title: '',
    value: 25000,
    source: 'Website',
    priority: 'medium',
    notes: '',
  })

  const create = useApiMutation(
    (input: typeof form) => api('/leads', { method: 'POST', json: input }),
    ['leads', 'overview'],
    {
      onSuccess: () => {
        toast('Lead created successfully', 'success')
        onClose()
      },
    },
  )

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Create Inbound / Prospect Lead"
      description="Add a new business prospect to your revenue qualification sequence."
      width={520}
      footer={
        <div className="flex items-center gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={create.isPending} onClick={() => create.mutate(form)}>
            Create Lead
          </Button>
        </div>
      }
    >
      <div className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="First Name *">
            <Input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
          </Field>
          <Field label="Last Name">
            <Input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Company Name">
            <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
          </Field>
          <Field label="Job Title">
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Email Address">
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Field label="Est. Deal Value ($)">
            <Input
              type="number"
              value={form.value}
              onChange={(e) => setForm({ ...form, value: Number(e.target.value) })}
            />
          </Field>
          <Field label="Source">
            <Select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
              <option value="Website">Inbound Web</option>
              <option value="LinkedIn">LinkedIn</option>
              <option value="Referral">Partner Referral</option>
              <option value="Outbound">Outbound Campaign</option>
              <option value="Event">Conference / Event</option>
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High (Urgent)</option>
            </Select>
          </Field>
        </div>

        <Field label="Discovery Notes">
          <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </div>
    </Dialog>
  )
}
