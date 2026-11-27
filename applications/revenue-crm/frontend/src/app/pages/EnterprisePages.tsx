import { Award, Plus, Workflow } from 'lucide-react'
import { useState } from 'react'

import { Badge, Button, Card, Dialog, Field, Input, PageHeader, Select, Skeleton, useToast } from '../components/ui'
import { api, useApiMutation, useAuditLogs, useLeaderboard, useTeamMembers } from '../lib/api'
import { money, relativeTime } from '../lib/format'

export function TeamPage() {
  const { data: teamData } = useTeamMembers()
  const { data: leadData } = useLeaderboard()
  const [creating, setCreating] = useState(false)
  const items = teamData?.items ?? []
  const leaderboard = leadData?.leaderboard ?? []

  return (
    <div className="mx-auto max-w-[1400px] p-6 lg:p-8 space-y-6">
      <PageHeader
        title="Sales Team & Targets"
        subtitle="Manage sales representatives, target quotas, and actual revenue leaderboards."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            Add Team Member
          </Button>
        }
      />

      {/* Actual Data-Driven Leaderboard */}
      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-bold text-[#101828] dark:text-white">Active Revenue Leaderboard</h3>
            <p className="text-[12.5px] text-[#667085] dark:text-[#94A3B8]">Calculated purely from verified Won deals in database</p>
          </div>
          <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#D97706]">
            <Award className="size-4" /> Real-time Quota Ranking
          </span>
        </div>

        <div className="mt-4 divide-y divide-[#EAECF0] dark:divide-[#1F2937]">
          {leaderboard.map((rep, idx) => (
            <div key={rep.id} className="flex items-center justify-between py-3">
              <div className="flex items-center gap-3">
                <span className="grid size-6 place-items-center rounded-full bg-[#EFF6FF] text-[11px] font-bold text-[#2563EB]">
                  #{idx + 1}
                </span>
                <div>
                  <div className="font-semibold text-[#101828] dark:text-white">{rep.name}</div>
                  <div className="text-[12px] text-[#667085] dark:text-[#94A3B8]">{rep.role} • {rep.email}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="font-bold tabular-nums text-[#101828] dark:text-white">{money(rep.revenue)}</div>
                <div className="text-[12px] text-[#667085] dark:text-[#94A3B8]">{rep.dealsWon} deals won</div>
              </div>
            </div>
          ))}
          {leaderboard.length === 0 && <p className="py-4 text-center text-[13px] text-[#667085]">No performance records yet</p>}
        </div>
      </Card>

      {/* Team Roster */}
      <Card className="overflow-hidden">
        <div className="p-4 font-semibold text-[#101828] dark:text-white">Team Roster</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead className="border-b border-[#EAECF0] bg-[#F8FAFC] text-[12px] font-semibold uppercase text-[#667085] dark:border-[#1F2937] dark:bg-[#1E293B] dark:text-[#94A3B8]">
              <tr>
                <th className="px-5 py-3">Representative</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAECF0] dark:divide-[#1F2937]">
              {items.map((m) => (
                <tr key={m.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#1F2937]/50">
                  <td className="px-5 py-3.5 font-semibold text-[#101828] dark:text-white">{m.name}</td>
                  <td className="px-5 py-3.5 text-[#667085] dark:text-[#94A3B8]">{m.email}</td>
                  <td className="px-5 py-3.5 text-[#667085] dark:text-[#94A3B8] capitalize">{m.role.replace('_', ' ')}</td>
                  <td className="px-5 py-3.5 text-[#667085] dark:text-[#94A3B8]">{m.department || 'Sales'}</td>
                  <td className="px-5 py-3.5">
                    <Badge tone={m.status === 'active' ? 'success' : 'neutral'}>{m.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <AddTeamDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}

function AddTeamDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({ name: '', email: '', role: 'sales_rep', department: 'Enterprise Sales' })
  const create = useApiMutation((input: typeof form) => api('/team', { method: 'POST', json: input }), ['team', 'leaderboard'], {
    onSuccess: () => {
      toast('Team member added successfully', 'success')
      onClose()
    },
  })

  return (
    <Dialog open={open} onClose={onClose} title="Add Team Member" footer={<Button variant="primary" loading={create.isPending} onClick={() => create.mutate(form)}>Save</Button>}>
      <div className="space-y-3">
        <Field label="Full Name *">
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label="Work Email *">
          <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label="Role">
          <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="sales_rep">Sales Representative</option>
            <option value="account_exec">Account Executive</option>
            <option value="sales_manager">Sales Manager</option>
            <option value="vp_sales">VP of Sales</option>
          </Select>
        </Field>
      </div>
    </Dialog>
  )
}

export function AutomationPage() {
  const toast = useToast()
  const [running, setRunning] = useState(false)

  const triggerRun = async () => {
    setRunning(true)
    try {
      const res = await api<{ automatedTasksCreated: number; status: string }>('/ai/run-automations', { method: 'POST' })
      toast(`Automation complete: ${res.automatedTasksCreated} auto-actions executed`, 'success')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="mx-auto max-w-[1400px] p-6 lg:p-8 space-y-6">
      <PageHeader
        title="Automation Engine"
        subtitle="Configure event-driven pipeline triggers, follow-up automations, and SLA alerts."
        actions={
          <Button variant="primary" loading={running} onClick={triggerRun}>
            <Workflow className="size-4" />
            Run Background Engine Now
          </Button>
        }
      />

      <Card className="p-5">
        <h3 className="text-[15px] font-bold text-[#101828] dark:text-white">Active Automation Rules</h3>
        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-[#EAECF0] p-3.5 dark:border-[#1F2937]">
            <div>
              <div className="font-semibold text-[#101828] dark:text-white">Stagnant Deal Follow-up Generator</div>
              <div className="text-[12.5px] text-[#667085] dark:text-[#94A3B8]">
                Trigger: Deal untouched for &gt; 5 days → Action: Automatically schedules urgent follow-up task
              </div>
            </div>
            <Badge tone="success">Active (System Core)</Badge>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#EAECF0] p-3.5 dark:border-[#1F2937]">
            <div>
              <div className="font-semibold text-[#101828] dark:text-white">Lead Qualification Velocity Check</div>
              <div className="text-[12.5px] text-[#667085] dark:text-[#94A3B8]">
                Trigger: Lead status moves to 'qualified' → Action: Prompts conversion dialog & Deal proposal setup
              </div>
            </div>
            <Badge tone="success">Active</Badge>
          </div>
        </div>
      </Card>
    </div>
  )
}

export function AuditLogsPage() {
  const { data, isLoading } = useAuditLogs()
  const items = data?.items ?? []

  return (
    <div className="mx-auto max-w-[1400px] p-6 lg:p-8 space-y-6">
      <PageHeader title="Security & Audit Logs" subtitle="Tamper-evident record of all CRM transactions, updates, and user activities." />
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-4 space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : (
          <table className="w-full text-left text-[13.5px]">
            <thead className="border-b border-[#EAECF0] bg-[#F8FAFC] text-[12px] font-semibold uppercase text-[#667085] dark:border-[#1F2937] dark:bg-[#1E293B]">
              <tr>
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-5 py-3">Actor</th>
                <th className="px-5 py-3">Action</th>
                <th className="px-5 py-3">Entity Type</th>
                <th className="px-5 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAECF0] dark:divide-[#1F2937]">
              {items.map((log) => (
                <tr key={log.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#1F2937]/50">
                  <td className="px-5 py-3 text-[#667085] dark:text-[#94A3B8]">{relativeTime(log.created_at)}</td>
                  <td className="px-5 py-3 font-medium text-[#101828] dark:text-white">{log.actor_email || 'System'}</td>
                  <td className="px-5 py-3 font-semibold text-[#2563EB]">{log.action}</td>
                  <td className="px-5 py-3 text-[#667085] dark:text-[#94A3B8]">{log.entity_type}</td>
                  <td className="px-5 py-3 text-[#667085] dark:text-[#94A3B8] truncate max-w-xs">{log.details || '—'}</td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#667085]">Audit logs securely initialized. Actions will be logged here.</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}
