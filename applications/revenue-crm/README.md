# ESSENZIAT REVENUE OS
### Advanced B2B Sales CRM & Revenue Operations Operating System

**ESSENZIAT REVENUE OS** is an enterprise-grade commercial operations platform engineered for high-velocity B2B sales teams. Built on Cloudflare Workers edge architecture, Cloudflare D1 (SQLite), Cloudflare R2 object storage, React 19, and Tailwind CSS 4, it manages the entire commercial continuum from prospect discovery to cash realization.

---

## 🚀 Key Modules & Capabilities

### 1. Revenue Intelligence & Forecasting
- **Executive Revenue Dashboard:** Lifetime won revenue (`wonAllTime`), active pipeline, weighted projections, average deal size, win rates, and priority follow-ups.
- **Stage-Weighted Forecasting:** Transparent mathematical confidence projections (`lead` 10%, `qualified` 30%, `proposal` 50%, `negotiation` 70%, `closing` 90%).
- **Accounts Receivable Aging:** Automated delinquent debt analysis (`Current`, `1-30d`, `31-60d`, `60d+` overdue).

### 2. Complete Lead-to-Cash Lifecycle
- **Lead Qualification:** Inbound tracking, qualification stages, and **duplicate-safe conversion** to Contact + Company + Deal records.
- **Visual Opportunity Pipeline:** Drag-and-drop Kanban pipeline with deal stage history audit logging.
- **CPQ Quotations & Proposals:** Line-item pricing, SKU catalog integration, automatic subtotal/tax calculation, and one-click conversion to confirmed Sales Orders.
- **Sales Orders & Fulfillment:** Order status tracking (`confirmed`, `processing`, `delivered`) and one-click invoice generation.
- **Commercial Invoicing & Accounts Receivable:** Itemized tax invoices with multiple tax treatments (GST/VAT), payment terms, and automated balance-due reconciliation.
- **Multi-Tranche Payment Ledger:** Records full and partial payments, issues payment receipts (`PAY-YYYY-XXXXX`), and marks invoices/orders as settled.

### 3. AI Sales Intelligence
- **Dual-Mode Intelligence Engine:** Transparent status indicator showing active mode (live LLM via OpenAI/Gemini vs. deterministic heuristic rule engine).
- **Deal Health & Closing Recommendations:** Real-time risk detection and tactical negotiation talking points.
- **Human-in-the-Loop Email Drafter:** Generates contextual follow-up emails presented in an editable review workspace prior to dispatch.

### 4. Enterprise Architecture & Security
- **Versioned D1 Migrations:** Numbered migration scripts (`migrations/0001_*.sql`, `0002_*.sql`, `0003_*.sql`) tracked via `_migrations` table.
- **Absolute Tenant Isolation:** Every single query binds `owner_sub` to the cryptographically verified session.
- **CSRF & Edge Protection:** Mutating requests validate `Sec-Fetch-Site` and origin headers; sliding-window rate limiting with standard headers.

---

## 🛠️ Quick Start & Local Development

### Prerequisites
- Node.js v20+ / v22+ / v24+ LTS
- npm or pnpm

### 1. Install Dependencies
```sh
npm install
```

### 2. Run Database & Security Integration Tests
```sh
npm test
```
Executes all 17 unit, security, and SQLite D1 integration tests against real migration schemas in under 1.5 seconds.

### 3. Run Typecheck
```sh
npm run typecheck
```
Strict TypeScript verification across all 72 source files.

### 4. Production Build
```sh
npm run build
```
Generates optimized Cloudflare Worker bundle (260 kB) and code-split React 19 chunks (527 kB core chunk + route-level on-demand chunks).

### 5. Start Local Development Server
```sh
npm run dev
```
Starts Vite at `http://127.0.0.1:5174` with local Cloudflare D1 and Miniflare worker bindings. On localhost without a `FREEBUFF_CLIENT_ID`, the system automatically provisions a local development session seeded with enterprise lead-to-cash data.

### 6. Run Browser E2E Automation
```sh
node tests/browser-e2e.mjs
```
Executes 22 real browser actions using Playwright against the live application, testing navigation, search, filters, modals, drawers, and captures 20 screenshots into `e2e-screenshots/`.

---

## 📚 Complete Documentation Suite

All detailed architectural and operational documentation is located in the `docs/` directory:

| Document | Description |
| :--- | :--- |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Technical architecture, Cloudflare stack, and code-splitting |
| [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Complete D1 schema reference, tables, and migration tracking |
| [API_REFERENCE.md](docs/API_REFERENCE.md) | Endpoint specifications, payloads, queries, and responses |
| [SECURITY.md](docs/SECURITY.md) | Multi-tenant isolation model, CSRF defense, and rate limiting |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Cloudflare D1/R2 provisioning and production release guide |
| [TESTING.md](docs/TESTING.md) | Unit, integration, and browser Playwright E2E testing guide |
| [USER_GUIDE.md](docs/USER_GUIDE.md) | End-user manual covering Lead-to-Cash, Invoicing, and AI Assistant |
| [FEATURE_MATRIX.md](docs/FEATURE_MATRIX.md) | Implemented capabilities vs external integration boundaries |
| [KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) | Architectural trade-offs, isolate rate limits, and ledger mode |

---

## 📂 Project Structure

```
├── migrations/                # Versioned SQL migrations for Cloudflare D1
│   ├── 0001_initial_schema.sql
│   ├── 0002_invoices_and_payments.sql
│   └── 0003_indexes_and_integrity.sql
├── docs/                      # Technical documentation suite
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   ├── API_REFERENCE.md
│   ├── SECURITY.md
│   ├── DEPLOYMENT.md
│   ├── TESTING.md
│   ├── USER_GUIDE.md
│   ├── FEATURE_MATRIX.md
│   └── KNOWN_LIMITATIONS.md
├── e2e-screenshots/           # 20 visual proof screenshots from browser E2E suite
├── src/
│   ├── app/                   # React 19 Frontend
│   │   ├── components/        # Obsidian design system primitives & Shell
│   │   ├── pages/             # Route modules (Overview, Leads, Deals, Invoices, etc.)
│   │   └── lib/               # API client, TanStack hooks, and formatters
│   ├── shared/                # Universal TypeScript contracts & types
│   └── worker/                # Cloudflare Workers Hono API
│       ├── routes/            # Workspace, Leads, Companies, Deals, SalesOps, AI, Reports
│       ├── auth.ts            # Freebuff auth & CSRF verification
│       ├── db.ts              # D1 connection & migration runner
│       ├── security.ts        # Rate limiter & payload protection
│       └── seed.ts            # Enterprise sample data seeder
└── tests/                     # Unit, Security, and In-Memory D1 Integration Tests
    ├── unit.test.ts
    ├── security.test.ts
    ├── integration.test.ts
    └── browser-e2e.mjs        # Playwright E2E browser automation suite
```

---

## 🛡️ License
Private commercial software. All rights reserved by Essenziat Digital.
