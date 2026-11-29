import type { SaleItem } from './core';

export interface Customer {
  id: number;
  name: string;
  email: string;
  phone: string;
  gstin: string;
  address: string;
  state: string;
  city: string;
  pincode: string;
  customer_type: string;
  credit_limit: number;
  outstanding: number;
  notes: string;
  is_active: number;
  created_at: string;
  invoice_count?: number;
  open_invoices?: number;
  invoices?: CustomerInvoice[];
  payments?: CustomerPayment[];
}

export interface CustomerInvoice {
  id: number;
  invoice_number: string;
  customer_id: number;
  sale_id?: number;
  date: string;
  subtotal: number;
  discount: number;
  gst_total: number;
  cess: number;
  tcs_total: number;
  tds_total: number;
  total: number;
  amount_paid: number;
  amount_due: number;
  status: string;
  due_date?: string;
  notes: string;
  created_at: string;
  order_number?: string;
  payment_method?: string;
  item_count?: number;
  customer_name?: string;
  customer_gstin?: string;
  items?: SaleItem[];
}

export interface CustomerPayment {
  id: number;
  payment_number: string;
  customer_id: number;
  invoice_id?: number;
  amount: number;
  payment_method: string;
  reference: string;
  notes: string;
  recorded_at: string;
  customer_name?: string;
  invoice_number?: string;
  invoice_status?: string;
  invoice_total?: number;
}

export interface Return {
  id: number;
  return_number: string;
  sale_id?: number;
  customer_id?: number;
  customer_name: string;
  customer_gstin?: string;
  customer_type?: string;
  reason: string;
  status: string;
  return_date: string;
  processed_at?: string;
  notes: string;
  created_at: string;
  order_number?: string;
  payment_method?: string;
  subtotal?: number;
  gst_total?: number;
  tcs_total?: number;
  tds_total?: number;
  item_count?: number;
  total_amount?: number;
  items?: ReturnItem[];
}

export interface ReturnItem {
  id: number;
  return_id: number;
  product_id: number;
  quantity: number;
  unit_price: number;
  taxable_value: number;
  gst_amount: number;
  tcs_amount: number;
  tds_amount: number;
  amount: number;
  restocked: number;
  notes: string;
  created_at: string;
  name: string;
  sku: string;
  emoji: string;
  hsn_code: string;
  cost_price: number;
}

export interface DebitNote {
  id: number;
  dn_number: string;
  return_id?: number;
  customer_id?: number;
  reason: string;
  amount: number;
  status: string;
  issue_date: string;
  notes: string;
  created_at: string;
  customer_name?: string;
  customer_gstin?: string;
  return_number?: string;
  return_reason?: string;
}
