export type StockState = 'healthy' | 'low' | 'out';

export interface Product {
  id: number;
  sku: string;
  name: string;
  description: string;
  hsn_code: string;
  category_id: number | null;
  supplier_id: number | null;
  category_name: string | null;
  category_color: string | null;
  supplier_name: string | null;
  cost_price: number;
  sell_price: number;
  gst_rate: number;
  stock: number;
  reorder_level: number;
  unit: string;
  location: string;
  barcode: string;
  emoji: string;
  status: string;
  created_at: string;
  updated_at: string;
  stock_state: StockState;
  cost_value: number;
  retail_value: number;
  margin_pct: number;
}

export interface Movement {
  id: number;
  product_id: number;
  type: 'in' | 'out' | 'set' | 'adjust';
  quantity: number;
  reason: string;
  reference: string;
  unit_cost: number;
  actor: string;
  created_at: string;
  product_name: string;
  sku: string;
  emoji: string;
  unit: string;
  category_color: string | null;
}

export interface Category {
  id: number;
  name: string;
  color: string;
  icon: string;
  product_count?: number;
  units?: number;
  value?: number;
}

export interface Supplier {
  id: number;
  name: string;
  contact_name: string;
  email: string;
  phone: string;
  address: string;
  pincode: string;
  state: string;
  gstin: string;
  notes: string;
  created_at: string;
  product_count?: number;
  stock_value?: number;
  order_count?: number;
  spend?: number;
  attention_count?: number;
}

export interface PurchaseItem {
  id: number;
  purchase_id: number;
  product_id: number;
  quantity: number;
  unit_cost: number;
  hsn_code: string;
  taxable_value: number;
  gst_amount: number;
  gst_rate: number;
  name: string;
  sku: string;
  emoji: string;
  stock: number;
  unit: string;
}

export interface Purchase {
  id: number;
  po_number: string;
  supplier_id: number | null;
  warehouse_id: number | null;
  warehouse_name?: string | null;
  warehouse_code?: string | null;
  supplier_name: string | null;
  supplier_gstin: string;
  status: 'pending' | 'received' | 'cancelled';
  expected_date: string | null;
  notes: string;
  subtotal: number;
  gst_total: number;
  total: number;
  created_at: string;
  received_at: string | null;
  line_count: number;
  units: number;
  items?: PurchaseItem[];
}

export interface SaleItem {
  id: number;
  sale_id: number;
  product_id: number;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  hsn_code: string;
  taxable_value: number;
  gst_amount: number;
  gst_rate: number;
  tcs_amount: number;
  tds_amount: number;
  name: string;
  sku: string;
  emoji: string;
}

export interface Sale {
  id: number;
  order_number: string;
  customer_id: number | null;
  warehouse_id: number | null;
  warehouse_name?: string | null;
  warehouse_code?: string | null;
  customer_name: string;
  customer_gstin: string;
  shipping_state: string;
  customer_type: string;
  payment_method: string;
  subtotal: number;
  discount: number;
  gst_total: number;
  cess: number;
  tcs_total: number;
  tds_total: number;
  total: number;
  cost_total: number;
  created_at: string;
  line_count: number;
  units: number;
  items?: SaleItem[];
}

export interface ActivityEntry {
  id: number;
  action: string;
  entity: string;
  entity_id: number | null;
  details: string;
  tone: string;
  created_at: string;
}

export interface DashboardData {
  kpis: {
    products: number;
    units: number;
    cost_value: number;
    retail_value: number;
    potential_profit: number;
    low: number;
    out: number;
    suppliers: number;
    customers?: number;
    categories: number;
    revenue_30d: number;
    profit_30d: number;
    net_profit?: number;
    expenses?: number;
    purchases_spend?: number;
    orders_30d: number;
    avg_order: number;
    revenue_growth: number;
    units_in_30d: number;
    units_out_30d: number;
    margin_pct: number;
    health_pct: number;
    revenue_prev: number;
    turnover_ratio?: number;
    dead_stock_valuation?: number;
    pending_receiving_count?: number;
    pending_receiving_val?: number;
    pending_transfers_count?: number;
    pending_transfers_qty?: number;
  };
  revenueSeries: { month: string; label: string; revenue: number; cost: number; profit: number; orders: number }[];
  categoryBreakdown: { name: string; color: string; products: number; units: number; value: number }[];
  lowStock: {
    id: number;
    name: string;
    sku: string;
    stock: number;
    reorder_level: number;
    emoji: string;
    unit: string;
    cost_price: number;
    category_name: string | null;
    category_color: string | null;
  }[];
  topProducts: { id: number; name: string; sku: string; emoji: string; units: number; revenue: number }[];
  deadStock?: { id: number; name: string; sku: string; stock: number; cost_price: number; valuation: number }[];
  recentActivity: ActivityEntry[];
  weekFlow: { day: string; inbound: number; outbound: number }[];
}

export interface ReportsData {
  valuation: { name: string; color: string; products: number; units: number; cost_value: number; retail_value: number }[];
  monthly: { month: string; revenue: number; cost: number; profit: number; orders: number }[];
  paymentMix: { method: string; total: number; orders: number }[];
  topSellers: {
    id: number;
    name: string;
    sku: string;
    emoji: string;
    category_name: string | null;
    category_color: string | null;
    units: number;
    revenue: number;
    profit: number;
  }[];
  supplierSpend: { id: number; name: string; products: number; spend: number; orders: number }[];
  deadStock: { id: number; name: string; sku: string; emoji: string; stock: number; tied_capital: number; last_sold: string | null }[];
  health: { healthy: number; low: number; out: number };
  totals: {
    lifetime_revenue: number;
    lifetime_profit: number;
    lifetime_orders: number;
    stock_cost: number;
    stock_retail: number;
    avg_order: number;
  };
}

export interface ProductListResponse {
  items: Product[];
  total: number;
  page: number;
  pages: number;
  limit: number;
  summary: { products: number; units: number; cost_value: number; retail_value: number; low: number; out: number };
}
