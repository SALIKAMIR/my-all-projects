// ESSENZIAT REVENUE OS - Shared TypeScript Definitions
// Complete Sales CRM & Revenue Operations Type System

export type ContactStatus = 'lead' | 'active' | 'customer' | 'churned'
export const CONTACT_STATUSES: ContactStatus[] = ['lead', 'active', 'customer', 'churned']

export type DealStage = 'lead' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost'
export const DEAL_STAGES: { key: DealStage; label: string; tone: string; probability: number }[] = [
  { key: 'lead', label: 'Lead', tone: '#94A3B8', probability: 10 },
  { key: 'qualified', label: 'Qualified', tone: '#818CF8', probability: 35 },
  { key: 'proposal', label: 'Proposal', tone: '#2563EB', probability: 60 },
  { key: 'negotiation', label: 'Negotiation', tone: '#7C3AED', probability: 80 },
  { key: 'won', label: 'Won', tone: '#16A34A', probability: 100 },
  { key: 'lost', label: 'Lost', tone: '#DC2626', probability: 0 },
]

export type ActivityKind = 'note' | 'call' | 'email' | 'meeting' | 'stage' | 'file' | 'created' | 'payment'

export interface Company {
  id: string
  name: string
  domain: string | null
  industry: string | null
  size: string | null
  annualRevenue?: number | null
  phone?: string | null
  email?: string | null
  address?: string | null
  city?: string | null
  country?: string | null
  location: string | null
  description?: string | null
  status?: string
  hue: number
  createdAt: number
  updatedAt: number
  contactCount?: number
  dealCount?: number
  openValue?: number
}

export interface Contact {
  id: string
  companyId: string | null
  companyName?: string | null
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  title: string | null
  status: ContactStatus
  avatarKey: string | null
  hue: number
  lastActivityAt: number
  createdAt: number
  updatedAt: number
}

export interface Lead {
  id: string
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  company: string | null
  title: string | null
  source: string
  status: 'new' | 'contacted' | 'qualified' | 'unqualified' | 'nurturing' | 'converted' | 'lost'
  priority: 'low' | 'medium' | 'high'
  assignedTo: string | null
  value: number
  industry: string | null
  location: string | null
  website: string | null
  notes: string | null
  convertedAt: number | null
  convertedContactId: string | null
  convertedCompanyId: string | null
  convertedDealId: string | null
  createdAt: number
  updatedAt: number
}

export interface Deal {
  id: string
  title: string
  companyId: string | null
  companyName?: string | null
  contactId: string | null
  contactName?: string | null
  contactHue?: number | null
  pipelineId?: string | null
  value: number
  stage: DealStage
  position: number
  closeDate: string | null
  lostReason?: string | null
  createdAt: number
  updatedAt: number
}

export interface Activity {
  id: string
  kind: ActivityKind
  body: string
  contactId: string | null
  dealId: string | null
  companyId: string | null
  leadId?: string | null
  contactName?: string | null
  dealTitle?: string | null
  createdAt: number
}

export interface Task {
  id: string
  title: string
  description?: string | null
  type?: string
  priority?: string
  dueAt: number | null
  doneAt: number | null
  contactId: string | null
  dealId: string | null
  leadId?: string | null
  assignedTo?: string | null
  contactName?: string | null
  dealTitle?: string | null
  createdAt: number
}

export interface Product {
  id: string
  name: string
  sku: string | null
  category: string | null
  description: string | null
  price: number
  taxRate: number
  status: string
  createdAt: number
}

export interface QuotationItem {
  id: string
  quotationId?: string
  productId?: string | null
  description: string
  quantity: number
  unitPrice: number
  total: number
}

export interface Quotation {
  id: string
  quoteNumber: string
  customerId: string | null
  customerName: string
  customerEmail: string | null
  dealId: string | null
  subtotal: number
  discountAmount: number
  taxAmount: number
  total: number
  status: 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'expired'
  validUntil: string | null
  terms: string | null
  notes: string | null
  items?: QuotationItem[]
  createdAt: number
  updatedAt: number
}

export interface Proposal {
  id: string
  title: string
  dealId: string | null
  customerId: string | null
  customerName: string
  scopeOfWork: string | null
  pricingTotal: number
  status: 'draft' | 'sent' | 'under_review' | 'accepted' | 'rejected' | 'expired'
  validUntil: string | null
  terms: string | null
  createdAt: number
  updatedAt: number
}

export interface SalesOrderItem {
  id: string
  salesOrderId?: string
  productId?: string | null
  description: string
  quantity: number
  unitPrice: number
  total: number
}

export interface SalesOrder {
  id: string
  orderNumber: string
  customerName: string
  quotationId: string | null
  dealId: string | null
  total: number
  status: 'pending' | 'processing' | 'confirmed' | 'delivered' | 'cancelled'
  paymentStatus: 'unpaid' | 'partial' | 'paid'
  deliveryNotes: string | null
  items?: SalesOrderItem[]
  createdAt: number
  updatedAt: number
}

export type InvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'void'
export const INVOICE_STATUSES: InvoiceStatus[] = ['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'void']

export interface InvoiceItem {
  id: string
  invoiceId?: string
  productId?: string | null
  description: string
  quantity: number
  unitPrice: number
  taxRate: number
  amount: number
}

export interface Invoice {
  id: string
  invoiceNumber: string
  salesOrderId: string | null
  quotationId: string | null
  dealId: string | null
  companyId: string | null
  contactId: string | null
  customerName: string
  customerEmail: string | null
  billingAddress: string | null
  subtotal: number
  discountAmount: number
  taxAmount: number
  taxRate: number
  total: number
  amountPaid: number
  balanceDue: number
  status: InvoiceStatus
  issueDate: string
  dueDate: string
  paymentTerms: string | null
  notes: string | null
  currency: string
  gstTreatment?: string | null
  gstin?: string | null
  items?: InvoiceItem[]
  createdAt: number
  updatedAt: number
}

export type PaymentMethod = 'bank_transfer' | 'credit_card' | 'ach' | 'check' | 'cash' | 'stripe'
export const PAYMENT_METHODS: { key: PaymentMethod; label: string }[] = [
  { key: 'bank_transfer', label: 'Bank Transfer (Wire / NEFT / IMPS)' },
  { key: 'credit_card', label: 'Credit / Debit Card' },
  { key: 'ach', label: 'ACH / Direct Debit' },
  { key: 'check', label: 'Cheque' },
  { key: 'cash', label: 'Cash' },
  { key: 'stripe', label: 'Online Gateway (Stripe / Verified)' },
]

export interface Payment {
  id: string
  paymentNumber: string
  invoiceId: string
  invoiceNumber?: string
  companyId: string | null
  contactId: string | null
  customerName: string
  amount: number
  paymentMethod: PaymentMethod
  referenceNumber: string | null
  paymentDate: string
  status: 'completed' | 'pending' | 'refunded'
  notes: string | null
  receiptUrl?: string | null
  createdAt: number
  updatedAt: number
}

export interface TeamMember {
  id: string
  name: string
  email: string
  role: string
  department: string | null
  status: string
  createdAt: number
}

export interface SalesTarget {
  id: string
  teamMemberId: string | null
  memberName?: string
  period: string
  targetAmount: number
  wonAmount: number
  createdAt: number
}

export interface AutomationRule {
  id: string
  name: string
  trigger_event: string
  action_type: string
  config: string | null
  is_active: number
  created_at: number
}

export interface NotificationItem {
  id: string
  title: string
  body: string
  type: string
  link: string | null
  read_at: number | null
  created_at: number
}

export interface AuditLogItem {
  id: string
  actor_email: string | null
  action: string
  entity_type: string
  entity_id: string | null
  details: string | null
  created_at: number
}

export interface StoredFile {
  id: string
  name: string
  size: number
  mime: string
  contactId: string | null
  dealId: string | null
  companyId: string | null
  createdAt: number
}

export interface Me {
  user: { sub: string; name?: string; email?: string; picture?: string }
  workspace: { name: string; seededAt: number | null }
  capabilities: { database: boolean; files: boolean; auth: 'freebuff' | 'development' }
}

export interface Overview {
  kpis: {
    pipelineValue: number
    weightedPipelineValue: number
    wonThisMonth: number
    wonLastMonth: number
    wonThisQuarter: number
    wonAllTime: number
    openDeals: number
    newContacts: number
    tasksDue: number
    averageDealSize: number
    winRate: number
    totalInvoiced: number
    totalCollected: number
    outstandingInvoices: number
  }
  revenueSeries: { label: string; value: number }[]
  stageTotals: { stage: DealStage; count: number; value: number }[]
  recentActivity: Activity[]
  upcomingTasks: Task[]
  topCompanies: { id: string; name: string; hue: number; openValue: number; dealCount?: number }[]
  recentDeals?: Deal[]
}

export interface AIDealAnalysis {
  healthScore: number
  sentiment: 'bullish' | 'neutral' | 'at-risk'
  confidenceScore: number
  insights: string[]
  recommendedActions: string[]
  keyRisks: string[]
  closingStrategies: string[]
  modelUsed: string
  isHeuristic: boolean
  generatedAt: number
}

export interface AIDraftEmailResponse {
  subject: string
  body: string
  wordCount: number
  tone: string
  modelUsed: string
  isHeuristic: boolean
}

export interface AutomationRunResponse {
  executedAt: number
  stagnantDealsDetected: number
  automatedTasksCreated: number
  tasks: Array<{ id: string; title: string }>
  status: string
}
