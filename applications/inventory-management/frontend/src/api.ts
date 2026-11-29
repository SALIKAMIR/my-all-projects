import type {
  ActivityEntry,
  Batch,
  Category,
  Customer,
  CustomerInvoice,
  CustomerPayment,
  DashboardData,
  DebitNote,
  EwayBill,
  ExpiryAlert,
  ExpiryAlertResponse,
  Gstr1Response,
  GstPeriod,
  GstSummary,
  Movement,
  Product,
  ProductListResponse,
  Purchase,
  ReportsData,
  Return,
  ReturnItem,
  Sale,
  SaleItem,
  StockTransfer,
  Supplier,
  TcsLiabilityResponse,
  UserAccount,
  Warehouse,
  WarehouseProduct,
  WarehouseProductListResponse,
} from './types';

const BASE = '/api';
const SESSION_KEY = 'essenziat.inventory.session';
export const AUTH_UNAUTHORIZED_EVENT = 'essenziat:inventory-unauthorized';

let sessionToken: string | null = null;

export function setSessionToken(token: string | null) {
  sessionToken = token;
  try {
    if (token) window.localStorage.setItem(SESSION_KEY, token);
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Private browsing or storage policy can reject writes; the in-memory token still works.
  }
}

export function readSessionToken(): string | null {
  if (sessionToken) return sessionToken;
  try {
    sessionToken = window.localStorage.getItem(SESSION_KEY);
  } catch {
    sessionToken = null;
  }
  return sessionToken;
}

export function clearSessionToken() {
  setSessionToken(null);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body) headers.set('Content-Type', 'application/json');
  const token = readSessionToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') {
      clearSessionToken();
      window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
    }
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

const get = <T>(path: string) => request<T>(path);
const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
const put = <T>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body: JSON.stringify(body) });
const patch = <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
const del = <T>(path: string) => request<T>(path, { method: 'DELETE' });

export type ProductQuery = {
  q?: string;
  category?: string | number;
  supplier?: string | number;
  state?: string;
  sort?: string;
  dir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
};

export const api = {
  dashboard: (period?: string) => get<DashboardData>(`/dashboard${period ? `?period=${period}` : ''}`),
  reports: () => get<ReportsData>('/reports'),
  activity: (limit = 40) => get<{ items: ActivityEntry[] }>(`/activity?limit=${limit}`),

  products: (query: ProductQuery = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<ProductListResponse>(`/products${qs ? `?${qs}` : ''}`);
  },
  product: (id: number) =>
    get<Product & { movements: Movement[]; variants?: import('./types').ProductVariant[]; lifetime_units: number; lifetime_revenue: number }>(`/products/${id}`),
  createProduct: (body: Partial<Product> & { warehouse_id?: number }) => post<Product>('/products', body),
  updateProduct: (id: number, body: Partial<Product> & { warehouse_id?: number }) => put<Product>(`/products/${id}`, body),
  deleteProduct: (id: number) => del<{ ok: boolean }>(`/products/${id}`),
  adjustStock: (id: number, body: { type: 'in' | 'out' | 'set'; quantity: number; reason?: string; reference?: string; warehouse_id?: number }) =>
    post<Product>(`/products/${id}/adjust`, body),
  productVariants: (id: number) => get<{ items: import('./types').ProductVariant[] }>(`/products/${id}/variants`),
  createVariant: (id: number, body: Partial<import('./types').ProductVariant>) =>
    post<import('./types').ProductVariant>(`/products/${id}/variants`, body),
  deleteVariant: (id: number, variantId: number) => del<{ ok: boolean }>(`/products/${id}/variants/${variantId}`),

  movements: (query: { q?: string; type?: string; product_id?: number; limit?: number } = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<{ items: Movement[]; summary: { units_in: number; units_out: number; entries: number }; total: number }>(
      `/movements${qs ? `?${qs}` : ''}`,
    );
  },

  suppliers: (q = '') => get<{ items: Supplier[]; total: number }>(`/suppliers${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  supplier: (id: number) => get<Supplier & { products: Product[]; purchases: Purchase[] }>(`/suppliers/${id}`),
  createSupplier: (body: Partial<Supplier>) => post<Supplier>('/suppliers', body),
  updateSupplier: (id: number, body: Partial<Supplier>) => put<Supplier>(`/suppliers/${id}`, body),
  deleteSupplier: (id: number) => del<{ ok: boolean }>(`/suppliers/${id}`),

  categories: () => get<{ items: Category[] }>('/categories'),

  purchases: (status = '') => get<{ items: Purchase[]; summary: Record<string, number> }>(`/purchases${status ? `?status=${status}` : ''}`),
  purchase: (id: number) => get<Purchase>(`/purchases/${id}`),
  createPurchase: (body: { supplier_id: number; warehouse_id?: number; expected_date?: string; notes?: string; items: { product_id: number; quantity: number; unit_cost: number }[] }) =>
    post<Purchase>('/purchases', body),
  receivePurchase: (id: number) => post<Purchase>(`/purchases/${id}/receive`),
  cancelPurchase: (id: number) => post<Purchase>(`/purchases/${id}/cancel`),
  deletePurchase: (id: number) => del<{ ok: boolean }>(`/purchases/${id}`),

  sales: (limit = 25, q = '') =>
    get<{ items: Sale[]; summary: { revenue: number; profit: number; orders: number } }>(
      `/sales?limit=${limit}${q ? `&q=${encodeURIComponent(q)}` : ''}`,
    ),
  sale: (id: number) => get<Sale>(`/sales/${id}`),
  createSale: (body: {
    customer_name?: string;
    customer_gstin?: string;
    customer_type?: string;
    shipping_state?: string;
    payment_method?: string;
    warehouse_id?: number;
    discount?: number;
    cess?: number;
    tcs_rate?: number;
    tds_amount?: number;
    items: { product_id: number; quantity: number; unit_price: number }[];
  }) => post<Sale>('/sales', body),

  // === Batch & Expiry ===
  batches: (query: { q?: string; product_id?: number; warehouse_id?: number; status?: string; page?: number; limit?: number; sort?: string } = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<{ items: Batch[]; total: number; page: number; pages: number; limit: number }>(`/batches${qs ? `?${qs}` : ''}`);
  },
  batch: (id: number) => get<Batch & { stock_by_batch?: Batch[] }>(`/batches/${id}`),
  createBatch: (body: {
    batch_number: string;
    product_id: number;
    warehouse_id?: number;
    quantity: number;
    mfg_date?: string;
    exp_date?: string;
    cost_price?: number;
    supplier_id?: number;
    po_number?: string;
    location_bin?: string;
  }) => post<Batch>('/batches', body),
  updateBatch: (id: number, body: Partial<{
    batch_number: string;
    quantity: number;
    mfg_date: string;
    exp_date: string;
    cost_price: number;
    supplier_id: number;
    po_number: string;
    status: string;
  }>) => put<Batch>(`/batches/${id}`, body),
  consumeBatch: (id: number, body: { quantity: number }) => post<Batch>(`/batches/${id}/consume`, body),
  batchStockByProduct: (productId: number) => get<{ product: { id: number; name: string; sku: string }; batches: Batch[]; total: number; items: Batch[] }>(`/batches/product/${productId}/stock`),
  expiryAlerts: (query: { severity?: string; page?: number; limit?: number; sort?: string } = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<ExpiryAlertResponse>(`/batches/alerts${qs ? `?${qs}` : ''}`);
  },
  acknowledgeAlert: (id: number) => post<ExpiryAlert>(`/batches/alerts/${id}/acknowledge`),

  // === Warehouse & Locations ===
  warehouses: (query: { q?: string; page?: number; limit?: number; sort?: string } = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<{ items: Warehouse[]; total: number; page: number; pages: number; limit: number }>(`/warehouses${qs ? `?${qs}` : ''}`);
  },
  warehouse: (id: number) => get<Warehouse & { products: WarehouseProduct[]; total_units: number; stock_value: number }>(`/warehouses/${id}`),
  createWarehouse: (body: {
    name: string;
    code: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstin?: string;
    contact_name?: string;
    phone?: string;
    email?: string;
  }) => post<Warehouse>('/warehouses', body),
  updateWarehouse: (id: number, body: Partial<{
    name: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    gstin: string;
    contact_name: string;
    phone: string;
    email: string;
    is_active: number;
  }>) => put<Warehouse>(`/warehouses/${id}`, body),
  deleteWarehouse: (id: number) => del<{ ok: boolean }>(`/warehouses/${id}`),
  warehouseProducts: (id: number, query: { limit?: number } = {}) => {
    const qs = query.limit ? `?limit=${query.limit}` : '';
    return get<WarehouseProductListResponse>(`/warehouses/${id}/products${qs}`);
  },
  transfers: (query: { status?: string; page?: number; limit?: number } = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<{ items: StockTransfer[]; total: number; page: number; pages: number; limit: number }>(`/warehouses/transfers${qs ? `?${qs}` : ''}`);
  },
  transfer: (id: number) => get<StockTransfer>(`/warehouses/transfers/${id}`),
  createTransfer: (body: {
    from_warehouse_id: number;
    to_warehouse_id: number;
    items: { product_id: number; quantity: number; batch_id?: number; unit_cost?: number }[];
    notes?: string;
  }) => post<StockTransfer>('/warehouses/transfers', body),
  completeTransfer: (id: number) => post<StockTransfer>(`/warehouses/transfers/${id}/complete`),
  cancelTransfer: (id: number) => post<StockTransfer>(`/warehouses/transfers/${id}/cancel`),

  // === Customers & Invoices ===
  customers: (query: { q?: string; type?: string; page?: number; limit?: number; sort?: string } = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<{ items: Customer[]; total: number; page: number; pages: number; limit: number }>(`/customers${qs ? `?${qs}` : ''}`);
  },
  customer: (id: number) => get<Customer>(`/customers/${id}`),
  createCustomer: (body: {
    name: string;
    email?: string;
    phone?: string;
    gstin?: string;
    address?: string;
    state?: string;
    city?: string;
    pincode?: string;
    customer_type?: string;
    credit_limit?: number;
    notes?: string;
  }) => post<Customer>('/customers', body),
  updateCustomer: (id: number, body: Partial<{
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
    notes: string;
    is_active: number;
  }>) => put<Customer>(`/customers/${id}`, body),
  deleteCustomer: (id: number) => del<{ ok: boolean }>(`/customers/${id}`),
  customerInvoices: (id: number, query: { status?: string; page?: number; limit?: number } = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<{ items: CustomerInvoice[]; total: number; page: number; pages: number; limit: number; summary: { unpaid: number; paid_total: number; cancelled_total: number; total: number }; customer: Customer }>(`/customers/${id}/invoices${qs ? `?${qs}` : ''}`);
  },
  customerInvoice: (invoiceId: number) => get<CustomerInvoice & { customer: Customer; items: SaleItem[] }>(`/customers/invoices/${invoiceId}`),
  customerPayments: (id: number, query: { page?: number; limit?: number } = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<{ items: CustomerPayment[]; total: number; page: number; pages: number; limit: number; customer: Customer }>(`/customers/${id}/payments${qs ? `?${qs}` : ''}`);
  },
  addCustomerPayment: (customerId: number, body: {
    amount: number;
    payment_method?: string;
    reference?: string;
    notes?: string;
  }) => post<CustomerPayment>(`/customers/${customerId}/pay`, body),
  createCustomerPayment: (customerId: number, body: {
    amount: number;
    payment_method?: string;
    reference?: string;
    notes?: string;
  }) => post<CustomerPayment>(`/customers/${customerId}/pay`, body),

  // === Returns & Debit Notes ===
  returns: (query: { q?: string; status?: string; customer_id?: number; sale_id?: number; page?: number; limit?: number; sort?: string } = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<{ items: Return[]; total: number; page: number; pages: number; limit: number; summary: { requested: number; approved: number; processed: number; cancelled: number; total: number } }>(`/returns${qs ? `?${qs}` : ''}`);
  },
  return_: (id: number) => get<Return & { items: ReturnItem[] }>(`/returns/${id}`),
  createReturn: (body: {
    sale_id: number;
    customer_id?: number;
    customer_name?: string;
    items: { product_id: number; quantity: number; unit_price?: number; tds_amount?: number; notes?: string }[];
    reason?: string;
    return_date?: string;
    notes?: string;
  }) => post<Return & { items: ReturnItem[] }>('/returns', body),
  approveReturn: (id: number) => post<Return>(`/returns/${id}/approve`),
  processReturn: (id: number) => post<Return>(`/returns/${id}/process`),
  cancelReturn: (id: number) => post<Return>(`/returns/${id}/cancel`),
  debitNotes: (query: { q?: string; status?: string; page?: number; limit?: number } = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<{ items: DebitNote[]; total: number; page: number; pages: number; limit: number; summary: { issued_total: number; adjusted_total: number; voided_total: number; total: number } }>(`/returns/debit-notes${qs ? `?${qs}` : ''}`);
  },
  adjustDebitNote: (id: number, body: { amount: number; notes?: string }) => post<DebitNote>(`/returns/debit-notes/${id}/adjust`, body),
  voidDebitNote: (id: number) => post<DebitNote>(`/returns/debit-notes/${id}/void`),

  // === GST Compliance & E-way bills ===
  gstSummary: (period?: string) => get<GstSummary>(`/gst/summary${period ? `?period=${period}` : ''}`),
  gstPeriods: () => get<{ periods: GstPeriod[] }>('/gst/periods'),
  gstr1: (period?: string) => get<Gstr1Response>(`/gst/gstr1${period ? `?period=${period}` : ''}`),
  tcsLiability: (period?: string) => get<TcsLiabilityResponse>(`/gst/tcs-liability${period ? `?period=${period}` : ''}`),
  ewayBills: (query: { status?: string; supplier_id?: number; customer_id?: number; page?: number; limit?: number } = {}) => {
    const params = new URLSearchParams();
    (Object.entries(query) as [string, any][]).forEach(([key, value]) => {
      if (value !== undefined && value !== null) params.set(key, String(value));
    });
    const qs = params.toString();
    return get<{ items: EwayBill[]; total: number; page: number; pages: number; limit: number }>(`/gst/eway-bills${qs ? `?${qs}` : ''}`);
  },
  ewayBill: (id: number) => get<EwayBill>(`/gst/eway-bills/${id}`),
  createEwayBill: (body: {
    document_number: string;
    document_type?: string;
    supplier_id?: number;
    customer_id?: number;
    supplier_name?: string;
    customer_name?: string;
    supplier_gstin?: string;
    customer_gstin?: string;
    from_place?: string;
    to_place?: string;
    vehicle_number?: string;
    transport_type?: string;
    distance?: string;
    reason?: string;
    total_value: number;
    notes?: string;
    eway_number?: string;
  }) => post<EwayBill>('/gst/eway-bills', body),
  extendEwayBill: (id: number, body?: { notes?: string }) => post<EwayBill>(`/gst/eway-bills/${id}/extend`, body),

  // === Expenses ===
  expenses: (query: { q?: string; category?: string } = {}) => {
    const params = new URLSearchParams();
    if (query.q) params.set('q', query.q);
    if (query.category) params.set('category', query.category);
    const qs = params.toString();
    return get<{ items: import('./types').Expense[]; summary: { total_expenses: number; this_month: number; total_count: number } }>(`/expenses${qs ? `?${qs}` : ''}`);
  },
  createExpense: (body: Partial<import('./types').Expense>) => post<import('./types').Expense>('/expenses', body),
  deleteExpense: (id: number) => del<{ ok: boolean }>(`/expenses/${id}`),

  // === Settings ===
  settings: () => get<{ settings: import('./types').CompanySettings }>('/settings'),
  updateSettings: (body: import('./types').CompanySettings) => put<{ settings: import('./types').CompanySettings; success: boolean }>('/settings', body),

  // === Company & Organization ===
  companyProfile: () => get<{ profile: import('./types').CompanyProfile; owners: import('./types').CompanyOwner[]; stats: { employeeCount: number; deptCount: number } }>('/organization/profile'),
  updateCompanyProfile: (body: Partial<import('./types').CompanyProfile>) => put<import('./types').CompanyProfile>('/organization/profile', body),
  createCompanyOwner: (body: Partial<import('./types').CompanyOwner>) => post<import('./types').CompanyOwner>('/organization/owners', body),
  deleteCompanyOwner: (id: number) => del<{ ok: boolean }>(`/organization/owners/${id}`),
  owners: () => get<{ items: import('./types').CompanyOwner[] }>('/organization/owners'),
  createOwner: (body: Partial<import('./types').CompanyOwner>) => post<import('./types').CompanyOwner>('/organization/owners', body),
  deleteOwner: (id: number) => del<{ ok: boolean }>(`/organization/owners/${id}`),
  employees: (query: { q?: string; department?: string } = {}) => {
    const params = new URLSearchParams();
    if (query.q) params.set('q', query.q);
    if (query.department) params.set('department', query.department);
    const qs = params.toString();
    return get<{ items: import('./types').Employee[]; departments: string[] }>(`/organization/employees${qs ? `?${qs}` : ''}`);
  },
  createEmployee: (body: Partial<import('./types').Employee>) => post<import('./types').Employee>('/organization/employees', body),
  updateEmployee: (id: number, body: Partial<import('./types').Employee>) => put<import('./types').Employee>(`/organization/employees/${id}`, body),
  deleteEmployee: (id: number) => del<{ ok: boolean }>(`/organization/employees/${id}`),

  // === Manufacturing & Raw Materials ===
  manufacturing: () => get<{
    items: import('./types').RawMaterial[];
    usageHistory: import('./types').RawMaterialUsage[];
    summary: { total_materials: number; total_valuation: number; low_materials: number };
  }>('/manufacturing'),
  createRawMaterial: (body: Partial<import('./types').RawMaterial>) => post<import('./types').RawMaterial>('/manufacturing', body),
  consumeRawMaterial: (body: { material_id: number; quantity_used: number; wastage_qty?: number; product_id?: number; reason?: string; reference?: string }) =>
    post<{ ok: boolean }>('/manufacturing/consume', body),

  // === Automations ===
  automations: () => get<{ items: import('./types').AutomationRule[] }>('/automation'),
  createAutomation: (body: Partial<import('./types').AutomationRule>) => post<import('./types').AutomationRule>('/automation', body),
  runAutomation: (id: number) => post<{ ok: boolean; message: string }>(`/automation/${id}/run`),
  deleteAutomation: (id: number) => del<{ ok: boolean }>(`/automation/${id}`),

  // === Unified Auth & Identity ===
  login: (body: { username: string; password: string }) => post<{ token: string; user: UserAccount }>('/auth/login', body),
  logout: () => post<{ ok: boolean }>('/auth/logout'),
  logoutAll: () => post<{ ok: boolean; message?: string }>('/auth/logout-all'),
  authMe: () => get<{ user: UserAccount; session?: string }>('/auth/me'),
  users: () => get<{ items: UserAccount[] }>('/auth/users'),
  changePassword: (body: { current_password: string; new_password: string }) =>
    post<{ ok: boolean; message: string }>('/auth/change-password', body),
  setUserStatus: (id: number, is_active: boolean) =>
    patch<{ ok: boolean; message: string }>(`/auth/users/${id}/status`, { is_active }),
  revokeUserSessions: (id: number) =>
    post<{ ok: boolean; message: string }>(`/auth/users/${id}/revoke-sessions`),
  resetUserPassword: (id: number, password: string) =>
    post<{ ok: boolean; message: string }>(`/auth/users/${id}/reset-password`, { password }),

  // === Advanced Enterprise Operations ===
  reconciliationSessions: (warehouseId?: number) =>
    get<{ items: import('./types').StockReconciliationSession[] }>(`/warehouses/reconciliation/sessions${warehouseId ? `?warehouse_id=${warehouseId}` : ''}`),
  createReconciliationSession: (body: { warehouse_id: number; session_code?: string; notes?: string; conducted_by?: string }) =>
    post<import('./types').StockReconciliationSession>('/warehouses/reconciliation/sessions', body),
  reconciliationDetails: (id: number) =>
    get<{ session: import('./types').StockReconciliationSession; items: import('./types').StockReconciliationItem[] }>(`/warehouses/reconciliation/sessions/${id}`),
  updateReconciliationItem: (itemId: number, body: { counted_qty: number; reason_code?: string; notes?: string }) =>
    put<{ ok: boolean; item: import('./types').StockReconciliationItem }>(`/warehouses/reconciliation/items/${itemId}`, body),
  commitReconciliation: (id: number) =>
    post<{ ok: boolean; message: string }>(`/warehouses/reconciliation/sessions/${id}/commit`),

  warehouseLocations: (warehouseId: number) =>
    get<{ items: import('./types').WarehouseLocation[] }>(`/warehouses/${warehouseId}/locations`),
  createWarehouseLocation: (warehouseId: number, body: Partial<import('./types').WarehouseLocation>) =>
    post<import('./types').WarehouseLocation>(`/warehouses/${warehouseId}/locations`, body),

  customerStatement: (customerId: number) =>
    get<import('./types').CustomerStatementResponse>(`/customers/${customerId}/statement`),

  adjustMovement: (body: { product_id: number; quantity: number; reason?: string; reference?: string; actor?: string; warehouse_id?: number }) =>
    post<{ ok: boolean; product: import('./types').Product }>('/movements/adjust', body),

  auditLogs: (limit?: number, entityType?: string, eventType?: string) => {
    const params = new URLSearchParams();
    if (limit) params.set('limit', String(limit));
    if (entityType) params.set('entity_type', entityType);
    if (eventType) params.set('event_type', eventType);
    const qs = params.toString();
    return get<{ items: import('./types').UniversalAuditLog[]; summary: { total_logs: number; distinct_entities: number; distinct_actors: number } }>(`/activity/audit${qs ? `?${qs}` : ''}`);
  },

  settingsDiagnostics: () =>
    get<{ database: any }>('/settings/diagnostics'),
  triggerBackup: () =>
    post<{ ok: boolean; filename: string; size_bytes: number; created_at: string; message: string }>('/settings/backup'),

  createUser: (body: Partial<import('./types').UserAccount> & { password?: string }) => post<import('./types').UserAccount>('/auth/users', body),
  updateUserPermissions: (id: number, body: Partial<import('./types').UserAccount>) => put<{ ok: boolean; message?: string }>('/auth/users/' + id + '/permissions', body),

  // === Ecosystem Integration Events & Global Search ===
  integrationEvents: () => get<{ items: import('./types').IntegrationEvent[]; summary: { total_events: number; completed_events: number; failed_events: number } }>('/ecosystem/events'),
  retryIntegrationEvent: (id: number) => post<{ ok: boolean; message: string }>(`/ecosystem/events/${id}/retry`),
  notifications: () => get<{ items: import('./types').SharedNotification[]; unreadCount: number }>('/ecosystem/notifications'),
  markNotificationsRead: () => post<{ ok: boolean }>('/ecosystem/notifications/mark-all-read'),
  globalSearch: (q: string) => get<{ results: { id: number; name: string; app: string; type: string; [k: string]: any }[] }>(`/ecosystem/search?q=${encodeURIComponent(q)}`),

  // === 10 STRATEGIC ENTERPRISE ECOSYSTEM MODULES ===
  // 1. Workspace
  workspaceChannels: () => get<{ items: import('./types').WorkspaceChannel[] }>('/enterprise/workspaces/channels'),
  createWorkspaceChannel: (body: Partial<import('./types').WorkspaceChannel>) => post<import('./types').WorkspaceChannel>('/enterprise/workspaces/channels', body),
  workspaceMessages: (channelId?: number, announcement?: boolean) => {
    const qs = new URLSearchParams();
    if (channelId) qs.set('channel_id', String(channelId));
    if (announcement) qs.set('announcement', 'true');
    const qStr = qs.toString();
    return get<{ items: import('./types').WorkspaceMessage[] }>(`/enterprise/workspaces/messages${qStr ? `?${qStr}` : ''}`);
  },
  sendWorkspaceMessage: (body: Partial<import('./types').WorkspaceMessage>) => post<import('./types').WorkspaceMessage>('/enterprise/workspaces/messages', body),
  workspaceTasks: () => get<{ items: import('./types').WorkspaceTask[] }>('/enterprise/workspaces/tasks'),
  createWorkspaceTask: (body: Partial<import('./types').WorkspaceTask>) => post<import('./types').WorkspaceTask>('/enterprise/workspaces/tasks', body),
  updateWorkspaceTask: (id: number, body: Partial<import('./types').WorkspaceTask>) => put<import('./types').WorkspaceTask>(`/enterprise/workspaces/tasks/${id}`, body),
  deleteWorkspaceTask: (id: number) => del<{ ok: boolean }>(`/enterprise/workspaces/tasks/${id}`),

  // 2. Projects
  projects: () => get<{ items: import('./types').EnterpriseProject[] }>('/enterprise/projects'),
  createProject: (body: Partial<import('./types').EnterpriseProject>) => post<import('./types').EnterpriseProject>('/enterprise/projects', body),
  updateProject: (id: number, body: Partial<import('./types').EnterpriseProject>) => put<import('./types').EnterpriseProject>(`/enterprise/projects/${id}`, body),
  deleteProject: (id: number) => del<{ ok: boolean }>(`/enterprise/projects/${id}`),
  projectMilestones: (projectId: number) => get<{ items: import('./types').ProjectMilestone[] }>(`/enterprise/projects/${projectId}/milestones`),
  createProjectMilestone: (projectId: number, body: Partial<import('./types').ProjectMilestone>) => post<import('./types').ProjectMilestone>(`/enterprise/projects/${projectId}/milestones`, body),

  // 3. Knowledge & SOP
  knowledgeArticles: (category?: string, q?: string) => {
    const qs = new URLSearchParams();
    if (category) qs.set('category', category);
    if (q) qs.set('q', q);
    const qStr = qs.toString();
    return get<{ items: import('./types').KnowledgeArticle[] }>(`/enterprise/knowledge${qStr ? `?${qStr}` : ''}`);
  },
  createKnowledgeArticle: (body: Partial<import('./types').KnowledgeArticle>) => post<import('./types').KnowledgeArticle>('/enterprise/knowledge', body),
  updateKnowledgeArticle: (id: number, body: Partial<import('./types').KnowledgeArticle>) => put<import('./types').KnowledgeArticle>(`/enterprise/knowledge/${id}`, body),
  deleteKnowledgeArticle: (id: number) => del<{ ok: boolean }>(`/enterprise/knowledge/${id}`),

  // 4. Service Desk
  serviceTickets: (status?: string) => get<{ items: import('./types').ServiceTicket[] }>(`/enterprise/servicedesk/tickets${status ? `?status=${status}` : ''}`),
  createServiceTicket: (body: Partial<import('./types').ServiceTicket>) => post<import('./types').ServiceTicket>('/enterprise/servicedesk/tickets', body),
  updateServiceTicket: (id: number, body: Partial<import('./types').ServiceTicket>) => put<import('./types').ServiceTicket>(`/enterprise/servicedesk/tickets/${id}`, body),

  // 5. Innovation Lab
  innovationIdeas: () => get<{ items: import('./types').InnovationIdea[] }>('/enterprise/innovation/ideas'),
  createInnovationIdea: (body: Partial<import('./types').InnovationIdea>) => post<import('./types').InnovationIdea>('/enterprise/innovation/ideas', body),
  updateInnovationIdea: (id: number, body: Partial<import('./types').InnovationIdea>) => put<import('./types').InnovationIdea>(`/enterprise/innovation/ideas/${id}`, body),
  voteInnovationIdea: (id: number) => post<import('./types').InnovationIdea>(`/enterprise/innovation/ideas/${id}/vote`),
  convertIdeaToProject: (id: number) => post<{ ok: boolean; project_id: number; project_code: string }>(`/enterprise/innovation/ideas/${id}/convert-to-project`),

  // 6. Contracts & Commitments
  contracts: () => get<{ items: import('./types').EnterpriseContract[] }>('/enterprise/contracts'),
  createContract: (body: Partial<import('./types').EnterpriseContract>) => post<import('./types').EnterpriseContract>('/enterprise/contracts', body),
  updateContract: (id: number, body: Partial<import('./types').EnterpriseContract>) => put<import('./types').EnterpriseContract>(`/enterprise/contracts/${id}`, body),
  deleteContract: (id: number) => del<{ ok: boolean }>(`/enterprise/contracts/${id}`),

  // 7. Business Calendar
  calendarEvents: () => get<{ items: import('./types').BusinessEvent[] }>('/enterprise/calendar/events'),
  createCalendarEvent: (body: Partial<import('./types').BusinessEvent>) => post<import('./types').BusinessEvent>('/enterprise/calendar/events', body),
  deleteCalendarEvent: (id: number) => del<{ ok: boolean }>(`/enterprise/calendar/events/${id}`),

  // 8. Market & Research
  competitors: () => get<{ items: import('./types').MarketCompetitor[] }>('/enterprise/market/competitors'),
  createCompetitor: (body: Partial<import('./types').MarketCompetitor>) => post<import('./types').MarketCompetitor>('/enterprise/market/competitors', body),
  marketObservations: () => get<{ items: import('./types').MarketObservation[] }>('/enterprise/market/observations'),
  createMarketObservation: (body: Partial<import('./types').MarketObservation>) => post<import('./types').MarketObservation>('/enterprise/market/observations', body),

  // 9. Simulation Studio
  scenarios: () => get<{ items: import('./types').BusinessScenario[] }>('/enterprise/simulations/scenarios'),
  createScenario: (body: Partial<import('./types').BusinessScenario>) => post<import('./types').BusinessScenario>('/enterprise/simulations/scenarios', body),
  deleteScenario: (id: number) => del<{ ok: boolean }>(`/enterprise/simulations/scenarios/${id}`),

  // 10. Integration Hub
  connectors: () => get<{ items: import('./types').IntegrationConnector[] }>('/enterprise/integrations/connectors'),
  createConnector: (body: Partial<import('./types').IntegrationConnector>) => post<import('./types').IntegrationConnector>('/enterprise/integrations/connectors', body),
  testConnectorSync: (id: number) => post<{ ok: boolean; status: string; message: string }>(`/enterprise/integrations/connectors/${id}/test-sync`),
  deleteConnector: (id: number) => del<{ ok: boolean }>(`/enterprise/integrations/connectors/${id}`),
};
