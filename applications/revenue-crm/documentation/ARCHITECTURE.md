# ESSENZIAT REVENUE OS — Architecture & Engineering Specification

## 1. System Overview

**ESSENZIAT REVENUE OS** is an enterprise-grade B2B Sales CRM and Revenue Operations Operating System engineered for Cloudflare Workers, Cloudflare D1 (SQLite), Cloudflare R2, React 19, and Tailwind CSS 4.

It governs the end-to-end commercial lifecycle from inbound lead discovery through multi-stage opportunity management, CPQ quotation generation, proposal tracking, sales order booking, tax invoicing, payment reconciliation, and revenue realization.

```
[ Inbound Leads / Channels ]
             │
             ▼
[ Lead Qualification & Scoring ] ──── (Duplicate-Safe Conversion)
             │
             ▼
[ Opportunities / Deals Pipeline ] ─── (AI Closing Intelligence & Stage History)
             │
             ▼
[ CPQ Quotations & Proposals ] ────── (Itemized Line Items & Catalog SKUs)
             │
             ▼
[ Confirmed Sales Orders ] ────────── (Fulfillment & Payment Tracking)
             │
             ▼
[ Commercial Tax Invoices ] ───────── (Aging Schedule, AR Balances & Tax)
             │
             ▼
[ Multi-Tranche Payments ] ────────── (Ledger Reconciliation & Receipts)
             │
             ▼
[ Revenue Forecasting & Analytics ] ─ (Committed Pipeline & Stage-Weighted Projections)
```

---

## 2. Technical Stack

| Tier | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend Framework** | React 19 + TypeScript (Strict Mode) | Component model, hooks, strict null checks |
| **Routing & Code-Splitting** | React Router v8 + `React.lazy` / `Suspense` | High-density routing with split route bundles (Leads, Deals, Invoices, Forecast, Payments, Reports) |
| **State & Data Caching** | TanStack Query 5 (`@tanstack/react-query`) | Optimistic mutations, query invalidation, background cache sync |
| **Visual Architecture** | Tailwind CSS 4 + Obsidian Ink Design System | Dark-first tokenized palette (`#090D16`, `#0E1424`, `#141C30`), restrained radii, high data density |
| **Drag & Drop** | `@dnd-kit/core` + `@dnd-kit/sortable` | Accessible, touch-compatible Kanban pipeline interaction |
| **Backend Runtime** | Cloudflare Workers (Edge Execution) | Globally distributed serverless runtime with ultra-low latency |
| **API Framework** | Hono 4 | Lightweight, ultra-fast routing with middleware pipeline |
| **Database** | Cloudflare D1 (SQLite) + Versioned Migrations | Parameterized SQL execution with `_migrations` tracker |
| **Object Storage** | Cloudflare R2 | S3-compatible asset and file attachment storage with tenant ownership enforcement |
| **Authentication** | Freebuff Auth (`@freebuff/auth`) + Edge Token Verification | OAuth2/OIDC JWT resolution with localhost development fallback |

---

## 3. Database Architecture & Versioned Migrations

Rather than naive `CREATE TABLE IF NOT EXISTS` initialization on random HTTP requests, the platform executes versioned, tracked schema migrations:

1. `migrations/0001_initial_schema.sql`: Core multi-tenant entities (`workspaces`, `companies`, `contacts`, `leads`, `deals`, `pipelines`, `tasks`, `activities`, `products`, `quotations`, `proposals`, `sales_orders`, `team_members`, `sales_targets`, `automation_rules`, `audit_logs`, `files`).
2. `migrations/0002_invoices_and_payments.sql`: Financial ledger entities (`invoices`, `invoice_items`, `payments`, `sales_order_items`, and the `_migrations` table).
3. `migrations/0003_indexes_and_integrity.sql`: Multi-column indexes supporting composite tenant filtering (`owner_sub` + primary key / status / date).

### Database Migration Runner (`src/worker/db.ts`)
The `ensureSchema(db)` engine maintains a `WeakMap<object, Promise<void>>` lock per database instance, ensuring concurrent database isolation. It queries the `_migrations` table before running unapplied scripts, ensuring predictable, idempotent execution across both local Miniflare D1 and production Cloudflare D1.

---

## 4. Multi-Tenant Isolation & Security Model

1. **Owner-Sub Scoping**: Every database read, insert, update, and delete strictly enforces `owner_sub = ?` binding resolved from verified JWT claims (`c.get('user').sub`). Cross-tenant access is structurally prevented at the SQL layer.
2. **CSRF Protection**: All state-mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) are verified by custom CSRF middleware inspecting `Sec-Fetch-Site` (`same-origin`, `same-site`, `none`) and origin matches.
3. **Isolate Rate Limiting**: Advisory memory-bounded sliding-window rate limiters protect write endpoints against bursts, with documented single-isolate execution boundaries.
4. **File Object-Level Authorization**: Cloudflare R2 files are registered in the `files` table with `owner_sub` ownership. Pre-signed upload, download, and delete operations authenticate ownership before interacting with the R2 bucket.

---

## 5. Dual-Mode AI Intelligence Architecture

The platform features an intelligent Deal Assistant operating in dual modes:
- **Live LLM Mode**: Server-side proxy connecting to OpenAI (`gpt-4o-mini`) or Google Gemini (`gemini-1.5-flash`) using secured Worker environment secrets (`OPENAI_API_KEY`, `GEMINI_API_KEY`). Secrets never enter client bundles.
- **Deterministic Heuristic Engine**: Zero-external-dependency heuristic fallback that performs stage velocity calculations, deal health scoring, risk factor identification, and structured next-best-action recommendations when no API keys are configured.
- **Honest User Interface**: The UI displays a live status indicator pill showing the active engine mode ("Live AI Model" vs "Deterministic Heuristic Engine") so users are never misled. All AI-generated email drafts require explicit human review and approval before dispatch.

---

## 6. Frontend Code Splitting & Performance

The client bundle is optimized with dynamic `React.lazy` chunks:
- Core Shell & Navigation: 527 kB main chunk
- Deals & Kanban Pipeline: 68 kB chunk
- Invoices & Commercial Billing: 21 kB chunk
- Leads & Inbound Discovery: 16 kB chunk
- Revenue Forecast & Projections: 13 kB chunk
- Analytics & Reports: 9 kB chunk
- Contacts & Companies: 6 kB chunks
Total initial gzipped transfer is ~162 kB, loading in under 300ms on broadband networks.
