export interface Batch {
  id: number;
  batch_number: string;
  product_id: number;
  warehouse_id?: number;
  quantity: number;
  mfg_date?: string;
  exp_date?: string;
  cost_price: number;
  supplier_id?: number;
  po_number?: string;
  status: string;
  created_at: string;
  product_name?: string;
  product_sku?: string;
  product_emoji?: string;
  product_gst_rate?: number;
  supplier_name?: string;
  warehouse_name?: string;
  warehouse_code?: string;
  stock_by_batch?: Batch[];
}

export interface ExpiryAlert {
  id: number;
  product_id: number;
  batch_id?: number;
  alert_date: string;
  quantity: number;
  days_remaining: number;
  severity: string;
  acknowledged: number;
  acknowledged_at?: string;
  created_at: string;
  product_name?: string;
  sku?: string;
  emoji?: string;
  batch_number?: string;
}

export interface ExpiryAlertResponse {
  items: ExpiryAlert[];
  total: number;
  page: number;
  pages: number;
  limit: number;
  summary?: { critical: number; warnings: number };
}

export interface GstSummary {
  period: string;
  filing_type: string;
  from_date: string;
  to_date: string;
  metrics: {
    total_outward_supply: number;
    total_cgst: number;
    total_sgst: number;
    total_igst: number;
    total_gst: number;
    total_cess: number;
    total_tcs: number;
    total_tds: number;
    total_value: number;
    invoice_count: number;
  };
  accounts: {
    total_outstanding: number;
    paid_invoice_count: number;
    total_invoices: number;
  };
  eway_bills: {
    active: number;
    expired: number;
  };
}

export interface Gstr1Row {
  invoice_number: string;
  invoice_date: string;
  customer_name: string;
  customer_gstin: string;
  place_of_supply: string;
  reverse_charge: string;
  taxable_value: number;
  igst_rate: number;
  igst_amount: number;
  cgst_rate: number;
  cgst_amount: number;
  sgst_rate: number;
  sgst_amount: number;
  cess_rate: number;
  cess_amount: number;
  total_value: number;
  TCS: number;
  TDS: number;
}

export interface Gstr1Response {
  period: string;
  from_date: string;
  to_date: string;
  rows: Gstr1Row[];
  totals: {
    total_outward_supply: number;
    total_igst: number;
    total_cgst: number;
    total_sgst: number;
    total_cess: number;
    total_gst: number;
    total_tcs: number;
    total_tds: number;
    invoice_count: number;
    total_value: number;
  };
}

export interface TcsLiabilityRow {
  invoice_number: string;
  customer_name: string;
  customer_gstin: string;
  invoice_date: string;
  taxable_value: number;
  tcs_rate: number;
  tcs_collected: number;
  tds_deducted: number;
  total_value: number;
}

export interface TcsLiabilityResponse {
  period: string;
  from_date: string;
  to_date: string;
  tcs_rate: number;
  details: TcsLiabilityRow[];
  totals: {
    total_taxable: number;
    tcs_collected: number;
    tcs_paid: number;
    'tcs_payable': number;
    tds_deducted: number;
    invoice_count: number;
    total_value: number;
  };
}

export interface EwayBill {
  id: number;
  eway_number: string;
  supplier_id?: number;
  customer_id?: number;
  document_number: string;
  document_type: string;
  supplier_name: string;
  customer_name: string;
  supplier_gstin: string;
  customer_gstin: string;
  from_place: string;
  to_place: string;
  vehicle_number: string;
  transport_type: string;
  distance: string;
  reason: string;
  total_value: number;
  status: string;
  generated_at?: string;
  expires_at?: string;
  notes: string;
  created_at: string;
  supplier_address?: string;
  customer_address?: string;
  is_expired?: boolean;
}

export interface GstPeriod {
  period_key: string;
  label: string;
  invoice_count: number;
  total_value: number;
  tcs_total: number;
  status: string;
}

export interface ProductVariant {
  id: number;
  product_id: number;
  sku: string;
  name: string;
  attribute_name: string;
  attribute_value: string;
  barcode: string;
  cost_price: number | null;
  sell_price: number | null;
  stock: number;
  created_at: string;
}
