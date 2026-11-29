
export interface Warehouse {
  id: number;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
  contact_name: string;
  phone: string;
  email: string;
  is_active: number;
  created_at: string;
  product_count?: number;
  total_units?: number;
  stock_value?: number;
}

export interface WarehouseProduct {
  id: number;
  product_id: number;
  name: string;
  sku: string;
  emoji: string;
  cost_price: number;
  sell_price: number;
  gst_rate: number;
  stock: number;
  reorder_level: number;
  location_bin: string;
  updated_at: string;
  value?: number;
  batch_id?: number;
  batch_number?: string;
  exp_date?: string;
  batch_qty?: number;
  batch_cost?: number;
}

export interface WarehouseProductListResponse {
  warehouse: Warehouse;
  products: WarehouseProduct[];
  total_units: number;
  total_value: number;
  items: WarehouseProduct[];
}

export interface StockTransfer {
  id: number;
  transfer_number: string;
  from_warehouse_id: number;
  to_warehouse_id: number;
  from_warehouse_name?: string;
  from_warehouse_code?: string;
  to_warehouse_name?: string;
  to_warehouse_code?: string;
  status: string;
  notes: string;
  created_at: string;
  completed_at?: string;
  item_count?: number;
  total_qty?: number;
  items?: TransferItem[];
}

export interface TransferItem {
  id: number;
  transfer_id: number;
  product_id: number;
  batch_id?: number;
  quantity: number;
  unit_cost: number;
  product_name?: string;
  sku?: string;
  emoji?: string;
  cost_price?: number;
  batch_number?: string;
  exp_date?: string;
  batch_available?: number;
}
