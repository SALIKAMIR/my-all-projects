import type { Expense, Invoice, InvoiceStatus, Paginated, Payment } from '../types';
import { api } from './api';

export type PaymentInput = {
  amount: number;
  method: string;
  paidAt: string;
  reference?: string | null;
  note?: string | null;
  bookingId?: string | null;
  eventId?: string | null;
  invoiceId?: string | null;
};

export type ExpenseInput = {
  description: string;
  category: string;
  amount: number;
  incurredAt: string;
  method: string;
  reference?: string | null;
  eventId?: string | null;
  venueId?: string | null;
  vendorId?: string | null;
};

export type InvoiceInput = {
  clientId: string;
  eventId?: string | null;
  issueDate: string;
  dueDate: string;
  taxRate: number;
  notes?: string | null;
  status: 'DRAFT' | 'SENT';
  items: { description: string; quantity: number; unitPrice: number }[];
};

export type FinanceSummary = {
  currency: string;
  currencySymbol: string;
  range: { from: string; to: string };
  totals: { revenue: number; expenses: number; refunds: number; profit: number; outstanding: number };
  monthly: { month: string; revenue: number; expenses: number; profit: number }[];
  paymentMethods: { method: string; amount: number }[];
  expenseCategories: { category: string; amount: number }[];
  aging: { current: number; days30: number; days60: number; days90: number };
  invoiceCount: number;
};

export type InvoiceDetail = Invoice & {
  organization?: { name: string; email?: string | null; addressLine?: string | null; city?: string | null; country?: string | null; taxLabel?: string; taxRate?: string | number };
};

export const financeApi = {
  summary: (params?: { from?: string; to?: string }) => api.get<FinanceSummary>('/finance/summary', params),
  payments: (params: {
    q?: string;
    method?: string;
    from?: string;
    to?: string;
    eventId?: string;
    bookingId?: string;
    page?: number;
    pageSize?: number;
  }) => api.get<Paginated<Payment> & { totalAmount: number }>('/finance/payments', params),
  recordPayment: (body: PaymentInput) => api.post<{ payment: Payment }>('/finance/payments', body),
  voidPayment: (id: string) => api.delete<{ ok: true }>(`/finance/payments/${id}`),
  receiptUrl: (id: string) => `/api/finance/payments/${id}/receipt`,
  expenses: (params: { q?: string; category?: string; eventId?: string; from?: string; to?: string; page?: number; pageSize?: number }) =>
    api.get<Paginated<Expense> & { totalAmount: number }>('/finance/expenses', params),
  recordExpense: (body: ExpenseInput) => api.post<{ expense: Expense }>('/finance/expenses', body),
  updateExpense: (id: string, body: Partial<ExpenseInput>) => api.patch<{ expense: Expense }>(`/finance/expenses/${id}`, body),
  deleteExpense: (id: string) => api.delete<{ ok: true }>(`/finance/expenses/${id}`),
  invoices: (params: { q?: string; status?: string; clientId?: string; eventId?: string; page?: number; pageSize?: number }) =>
    api.get<Paginated<Invoice> & { totalOutstanding: number }>('/finance/invoices', params),
  invoice: (id: string) => api.get<{ invoice: InvoiceDetail; paid: number; balance: number }>(`/finance/invoices/${id}`),
  createInvoice: (body: InvoiceInput) => api.post<{ invoice: Invoice }>('/finance/invoices', body),
  updateInvoice: (id: string, body: Partial<Omit<InvoiceInput, 'clientId'>>) =>
    api.patch<{ invoice: Invoice }>(`/finance/invoices/${id}`, body),
  voidInvoice: (id: string) => api.post<{ invoice: Invoice }>(`/finance/invoices/${id}/void`),
};

export const PAYMENT_METHODS = ['CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'ONLINE_OTHER'];
export const EXPENSE_CATEGORIES = ['VENDOR', 'VENUE', 'STAFF', 'LOGISTICS', 'MARKETING', 'EQUIPMENT', 'OTHER'];
export const INVOICE_STATUSES: InvoiceStatus[] = ['DRAFT', 'SENT', 'PARTIAL', 'PAID', 'OVERDUE', 'VOID'];
