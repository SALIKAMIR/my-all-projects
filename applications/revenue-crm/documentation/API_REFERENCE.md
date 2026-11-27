# ESSENZIAT REVENUE OS — API Reference Manual

All endpoints require authentication (except `/health`) and enforce strict tenant scoping via the user's verified JWT identity (`owner_sub`).

Base Path: `/api`

---

## 1. System & Health

### `GET /health`
Returns system status and database connectivity.
- **Auth**: None (Public)
- **Response**: `{ "status": "ok", "service": "essenziat-revenue-os", "timestamp": 1794508193252 }`

### `GET /me`
Returns current user profile, workspace settings, and backend capabilities.
- **Auth**: Required
- **Response**:
```json
{
  "user": {
    "sub": "active-user",
    "name": "Admin Workspace",
    "email": "admin@enterprise.local"
  },
  "workspace": {
    "name": "Enterprise Revenue OS",
    "seededAt": 1794508193252
  },
  "capabilities": {
    "database": true,
    "files": true,
    "auth": "development"
  }
}
```

### `POST /workspace/reset`
Wipes current tenant's records and restores the realistic enterprise seed dataset.
- **Auth**: Required
- **Response**: `{ "ok": true }`

---

## 2. Inbound Leads (`/api/leads`)

### `GET /leads`
Lists leads with search, status, and priority filtering.
- **Query Params**: `q`, `status`, `priority`, `source`, `sort`, `page`, `pageSize`
- **Response**: `{ "items": Lead[], "total": number, "page": number, "pageSize": number }`

### `POST /leads`
Creates a new inbound prospect lead.
- **Body**: `{ "firstName": "Devon", "lastName": "Kaufman", "company": "Kaufman FinTech", "email": "devon@kaufmanft.com", "value": 75000, "priority": "high", "source": "linkedin" }`
- **Response**: `{ "lead": Lead }`

### `POST /leads/:id/convert`
Performs atomic duplicate-safe lead conversion into an Account (Company), Contact, and Opportunity (Deal).
- **Body**: `{ "dealTitle": "Optional deal title", "dealValue": 75000, "closeDate": "2026-12-31" }`
- **Response**: `{ "success": true, "contactId": "...", "companyId": "...", "dealId": "..." }`

---

## 3. Deals & Opportunity Pipeline (`/api/deals`)

### `GET /deals`
Lists all commercial opportunities with stage, pipeline, and customer references.
- **Query Params**: `pipelineId`, `stage`, `q`
- **Response**: `{ "deals": Deal[], "stages": PipelineStage[] }`

### `PATCH /deals/:id/stage`
Updates a deal's stage with automatic stage duration history logging.
- **Body**: `{ "stage": "negotiation", "position": 0 }`
- **Response**: `{ "deal": Deal }`

### `GET /deals/:id/stage-history`
Returns chronological stage transitions and cycle duration metrics for a deal.
- **Response**: `{ "history": StageHistoryItem[] }`

---

## 4. CPQ & Commercial Operations (`/api/sales`)

### `GET /sales/quotations`
Lists commercial quotations.
- **Response**: `{ "items": Quotation[], "total": number }`

### `POST /sales/quotations`
Creates an itemized CPQ quotation with automatic subtotal, discount, and tax calculations.
- **Body**:
```json
{
  "customerName": "Northwind Traders",
  "companyId": "company-id",
  "dealId": "deal-id",
  "terms": "Net 30. Standard commercial SLA.",
  "validUntil": "2026-12-31",
  "items": [
    { "productId": "prod-1", "description": "Enterprise Platform License", "quantity": 1, "unitPrice": 36000, "discountPercent": 5, "taxRate": 18 }
  ]
}
```
- **Response**: `{ "quotation": Quotation }`

### `POST /sales/quotations/:id/accept`
Accepts a quotation and automatically generates a confirmed Sales Order.
- **Response**: `{ "success": true, "orderId": "..." }`

### `POST /sales/sales-orders/:id/invoice`
Generates a commercial tax invoice with unique sequential numbering from an order.
- **Response**: `{ "success": true, "invoiceId": "..." }`

---

## 5. Invoicing & Ledger (`/api/sales`)

### `GET /sales/invoices`
Lists tax invoices with aging, status, and customer filtering.
- **Query Params**: `q`, `status`, `page`, `pageSize`
- **Response**: `{ "items": Invoice[], "total": number, "page": number, "pageSize": number }`

### `GET /sales/invoices/:id`
Returns invoice details with itemized lines and associated payment history ledger.
- **Response**: `{ "invoice": Invoice, "payments": Payment[] }`

### `POST /sales/payments`
Records an internal payment against an invoice with automatic balance calculation and status transitions (`draft` → `partially_paid` → `paid`).
- **Body**:
```json
{
  "invoiceId": "invoice-id",
  "amount": 10000,
  "paymentMethod": "bank_transfer",
  "referenceNumber": "WIRE-2026-9912",
  "paymentDate": "2026-11-23",
  "notes": "First milestone payment tranche"
}
```
- **Response**: `{ "payment": Payment, "invoice": Invoice }`

---

## 6. Revenue Forecasting & Analytics (`/api/reports`)

### `GET /reports/summary`
Calculates comprehensive executive revenue KPIs:
- `wonAllTime`: Total realized won deal revenue
- `openDeals`: Active pipeline count and value
- `topCompanies`: Leading accounts ranked by pipeline valuation
- `winRate`: Historical win/loss ratio percentage
- `avgDealSize`: Average closed-won opportunity value

### `GET /reports/forecast`
Returns stage-weighted committed vs expected revenue projections for current and upcoming quarters.

### `GET /reports/ar-aging`
Returns Accounts Receivable aging breakdown (Current, 1-30 days, 31-60 days, 61-90 days, 90+ days overdue).

---

## 7. AI Sales Assistant (`/api/ai`)

### `GET /ai/status`
Returns active AI mode (`live` vs `heuristic`) and configured provider (`openai`, `gemini`, `none`).

### `POST /ai/deal-assistant`
Generates deal health scoring, risk factor analysis, and tailored engagement drafts.
- **Body**: `{ "dealId": "deal-id", "action": "analyze" | "draft_followup" | "objection_handling" }`
- **Response**: `{ "score": 85, "risks": [...], "recommendations": [...], "draft": "...", "mode": "heuristic" }`
