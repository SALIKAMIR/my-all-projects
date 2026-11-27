import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type {
  Activity,
  AuditLogItem,
  AutomationRule,
  Company,
  Contact,
  Deal,
  Invoice,
  Lead,
  Me,
  NotificationItem,
  Overview,
  Payment,
  Product,
  Proposal,
  Quotation,
  SalesOrder,
  StoredFile,
  Task,
  TeamMember,
} from '@shared/types'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message)
  }
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  const response = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...rest,
    headers: {
      accept: 'application/json',
      ...(json !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(rest.headers ?? {}),
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  if (!response.ok) {
    let message = response.statusText
    let code: string | undefined
    try {
      const body = (await response.json()) as { error?: string; message?: string }
      message = body.message ?? body.error ?? message
      code = body.error
    } catch {
      /* no body */
    }
    throw new ApiError(response.status, message, code)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

// Global Tanstack React-Query Hooks
export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/me'), retry: false, staleTime: 60_000 })
export const useOverview = (range: string = '30d') =>
  useQuery({ queryKey: ['overview', range], queryFn: () => api<Overview>(`/overview?range=${range}`), staleTime: 30_000 })

// Leads
export interface LeadsQuery {
  q?: string
  status?: string
  priority?: string
  source?: string
  sort?: string
  page?: number
  pageSize?: number
}
export const useLeads = (query?: LeadsQuery) => {
  const params = new URLSearchParams()
  if (query) {
    if (query.q) params.set('q', query.q)
    if (query.status) params.set('status', query.status)
    if (query.priority) params.set('priority', query.priority)
    if (query.source) params.set('source', query.source)
    if (query.sort) params.set('sort', query.sort)
    if (query.page !== undefined) params.set('page', String(query.page))
    if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize))
  }
  const qs = params.toString() ? `?${params.toString()}` : ''
  return useQuery({
    queryKey: ['leads', qs],
    queryFn: () => api<{ items: Lead[]; total: number; page: number; pageSize: number }>(`/leads${qs}`),
  })
}
export const useLead = (id: string | null) =>
  useQuery({ queryKey: ['lead', id], queryFn: () => api<{ lead: Lead }>(`/leads/${id}`), enabled: Boolean(id) })

// Contacts & Companies
export interface ContactsQuery {
  q?: string
  status?: string
  sort?: string
  page?: number
  companyId?: string
}

export const useContacts = (query?: string | ContactsQuery) => {
  const params = new URLSearchParams()
  if (typeof query === 'string') {
    if (query) params.set('q', query)
  } else if (query) {
    if (query.q) params.set('q', query.q)
    if (query.status) params.set('status', query.status)
    if (query.sort) params.set('sort', query.sort)
    if (query.page !== undefined) params.set('page', String(query.page))
    if (query.companyId) params.set('companyId', query.companyId)
  }
  const qs = params.toString() ? `?${params.toString()}` : ''
  return useQuery({
    queryKey: ['contacts', qs],
    queryFn: () => api<{ items: Contact[]; total: number; page: number; pageSize: number }>(`/contacts${qs}`),
  })
}

export const useContact = (id: string | null | undefined) =>
  useQuery({
    queryKey: ['contact', id],
    queryFn: () => api<{ contact: Contact; activities: Activity[]; deals: Deal[]; files: StoredFile[] }>(`/contacts/${id}`),
    enabled: Boolean(id),
  })

export const useCompanies = (query?: string | { q?: string; sort?: string; page?: number; pageSize?: number }) => {
  const params = new URLSearchParams()
  if (typeof query === 'string') {
    if (query) params.set('q', query)
  } else if (query) {
    if (query.q) params.set('q', query.q)
    if (query.sort) params.set('sort', query.sort)
    if (query.page !== undefined) params.set('page', String(query.page))
    if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize))
  }
  const qs = params.toString() ? `?${params.toString()}` : ''
  return useQuery({
    queryKey: ['companies', qs],
    queryFn: () => api<{ items: Company[]; total: number; page: number; pageSize: number }>(`/companies${qs}`),
  })
}

export const useCompany = (id: string | null | undefined) =>
  useQuery({
    queryKey: ['company', id],
    queryFn: () => api<{ company: Company; contacts: Contact[]; deals: Deal[]; activities: Activity[]; invoices?: Invoice[] }>(`/companies/${id}`),
    enabled: Boolean(id),
  })

// Deals & Tasks
export const useDeals = (query?: { stage?: string; q?: string }) => {
  const params = new URLSearchParams()
  if (query?.stage) params.set('stage', query.stage)
  if (query?.q) params.set('q', query.q)
  const qs = params.toString() ? `?${params.toString()}` : ''
  return useQuery({
    queryKey: ['deals', qs],
    queryFn: () => api<{ items: Deal[]; total: number; page: number; pageSize: number }>(`/deals${qs}`),
  })
}

export const useDeal = (id: string | null | undefined) =>
  useQuery({
    queryKey: ['deal', id],
    queryFn: () => api<{ deal: Deal; activities: Activity[]; files: StoredFile[]; stageHistory: Array<{ from_stage: string; to_stage: string; changed_at: number; reason?: string }>; invoices?: Invoice[] }>(`/deals/${id}`),
    enabled: Boolean(id),
  })

export const useTasks = () => useQuery({ queryKey: ['tasks'], queryFn: () => api<{ items: Task[] }>('/tasks') })

// Sales Operations: Products, Quotations, Proposals, Sales Orders
export const useProducts = (query?: { q?: string; category?: string }) => {
  const params = new URLSearchParams()
  if (query?.q) params.set('q', query.q)
  if (query?.category) params.set('category', query.category)
  const qs = params.toString() ? `?${params.toString()}` : ''
  return useQuery({ queryKey: ['products', qs], queryFn: () => api<{ items: Product[] }>(`/sales/products${qs}`) })
}

export const useQuotations = (query?: { q?: string; status?: string }) => {
  const params = new URLSearchParams()
  if (query?.q) params.set('q', query.q)
  if (query?.status) params.set('status', query.status)
  const qs = params.toString() ? `?${params.toString()}` : ''
  return useQuery({ queryKey: ['quotations', qs], queryFn: () => api<{ items: Quotation[] }>(`/sales/quotations${qs}`) })
}

export const useQuotation = (id: string | null | undefined) =>
  useQuery({ queryKey: ['quotation', id], queryFn: () => api<{ quotation: Quotation }>(`/sales/quotations/${id}`), enabled: Boolean(id) })

export const useProposals = () => useQuery({ queryKey: ['proposals'], queryFn: () => api<{ items: Proposal[] }>('/sales/proposals') })

export const useSalesOrders = () => useQuery({ queryKey: ['sales-orders'], queryFn: () => api<{ items: SalesOrder[] }>('/sales/sales-orders') })

export const useSalesOrder = (id: string | null | undefined) =>
  useQuery({ queryKey: ['sales-order', id], queryFn: () => api<{ order: SalesOrder }>(`/sales/sales-orders/${id}`), enabled: Boolean(id) })

// Invoicing & Payments (Lead-to-Cash Lifecycle)
export interface InvoicesQuery {
  q?: string
  status?: string
  page?: number
  pageSize?: number
}
export const useInvoices = (query?: InvoicesQuery) => {
  const params = new URLSearchParams()
  if (query?.q) params.set('q', query.q)
  if (query?.status) params.set('status', query.status)
  if (query?.page !== undefined) params.set('page', String(query.page))
  if (query?.pageSize !== undefined) params.set('pageSize', String(query.pageSize))
  const qs = params.toString() ? `?${params.toString()}` : ''
  return useQuery({
    queryKey: ['invoices', qs],
    queryFn: () => api<{ items: Invoice[]; total: number; page: number; pageSize: number }>(`/sales/invoices${qs}`),
  })
}

export const useInvoice = (id: string | null | undefined) =>
  useQuery({
    queryKey: ['invoice', id],
    queryFn: () => api<{ invoice: Invoice; payments: Payment[] }>(`/sales/invoices/${id}`),
    enabled: Boolean(id),
  })

export const usePayments = (query?: { q?: string; page?: number; pageSize?: number }) => {
  const params = new URLSearchParams()
  if (query?.q) params.set('q', query.q)
  if (query?.page !== undefined) params.set('page', String(query.page))
  if (query?.pageSize !== undefined) params.set('pageSize', String(query.pageSize))
  const qs = params.toString() ? `?${params.toString()}` : ''
  return useQuery({
    queryKey: ['payments', qs],
    queryFn: () => api<{ items: Payment[]; total: number; page: number; pageSize: number }>(`/sales/payments${qs}`),
  })
}

// Forecasting & Advanced Reports
export const useForecast = () =>
  useQuery({
    queryKey: ['forecast'],
    queryFn: () =>
      api<{
        methodology: string
        explanation: string
        summary: {
          totalPipelineValue: number
          weightedForecast: number
          commitForecast: number
          bestCaseForecast: number
          totalInvoiced: number
          totalReceivable: number
          totalCollected: number
          activeOpportunityCount: number
        }
        opportunities: Array<{
          id: string
          title: string
          company: string | null
          stage: string
          value: number
          probability: number
          weightedValue: number
          closeDate: string | null
        }>
      }>('/reports/forecast'),
  })

export const useInvoicesAging = () =>
  useQuery({
    queryKey: ['invoices-aging'],
    queryFn: () =>
      api<{
        agingSummary: { current: number; overdue_1_30: number; overdue_31_60: number; overdue_60_plus: number; paid: number }
        invoices: Array<Record<string, unknown>>
      }>('/reports/invoices-aging'),
  })

// Team & Target Management
export const useTeamMembers = () => useQuery({ queryKey: ['team'], queryFn: () => api<{ items: TeamMember[] }>('/team') })
export const useLeaderboard = () =>
  useQuery({
    queryKey: ['leaderboard'],
    queryFn: () => api<{ leaderboard: Array<{ id: string; name: string; email: string; role: string; dealsWon: number; revenue: number }> }>('/team/leaderboard'),
  })

// System Automations & Notifications
export const useAutomations = () => useQuery({ queryKey: ['automations'], queryFn: () => api<{ items: AutomationRule[] }>('/system/automations') })
export const useNotifications = () =>
  useQuery({ queryKey: ['notifications'], queryFn: () => api<{ items: NotificationItem[]; unreadCount: number }>('/system/notifications'), refetchInterval: 30_000 })
export const useAuditLogs = () => useQuery({ queryKey: ['audit-logs'], queryFn: () => api<{ items: AuditLogItem[] }>('/system/audit-logs') })

// AI Status & Intelligence
export const useAIStatus = () =>
  useQuery({
    queryKey: ['ai-status'],
    queryFn: () => api<{ isLlmConfigured: boolean; provider: string; model: string; activeMode: string; notice: string }>('/ai/status'),
  })

// Search
export const useSearch = (q: string) =>
  useQuery({
    queryKey: ['search', q],
    queryFn: () =>
      api<{
        contacts: Contact[]
        companies: Company[]
        deals: Deal[]
        leads: Lead[]
        tasks: Task[]
        quotations: Quotation[]
        invoices: Invoice[]
        payments: Payment[]
      }>(`/search?q=${encodeURIComponent(q)}`),
    enabled: q.trim().length > 0,
  })

// Generic Mutation Helper
export function useApiMutation<TVariables, TData = unknown>(
  fn: (vars: TVariables) => Promise<TData>,
  invalidate?: (string | undefined)[],
  options?: {
    onSuccess?: (data: TData, vars: TVariables) => void
    onError?: (error: Error, vars: TVariables) => void
  },
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (data, vars) => {
      invalidate?.forEach((k) => k && queryClient.invalidateQueries({ queryKey: [k] }))
      options?.onSuccess?.(data, vars)
    },
    onError: (err: Error, vars) => {
      options?.onError?.(err, vars)
    },
  })
}

export async function uploadFile(file: File, target: { contactId?: string; dealId?: string; companyId?: string }) {
  const form = new FormData()
  form.append('file', file)
  if (target.contactId) form.append('contactId', target.contactId)
  if (target.dealId) form.append('dealId', target.dealId)
  if (target.companyId) form.append('companyId', target.companyId)
  return api<{ file: StoredFile }>('/files', { method: 'POST', body: form })
}

export async function uploadAvatar(contactId: string, file: File) {
  const form = new FormData()
  form.append('avatar', file)
  return api<{ ok: true }>(`/files/avatar/${contactId}`, { method: 'POST', body: form })
}
