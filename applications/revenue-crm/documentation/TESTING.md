# ESSENZIAT REVENUE OS — Testing & QA Automation Guide

This guide describes the testing strategy, test suites, and verification procedures for ESSENZIAT REVENUE OS.

---

## 1. Test Architecture Overview

The platform implements a three-tier testing pyramid:
1. **Unit Tests (`tests/unit.test.ts`)**: Pure business logic verification (currency formatting, date utilities, pipeline stage math, tax calculations).
2. **Integration & Database Tests (`tests/integration.test.ts`)**: Real in-memory SQLite D1 database integration tests executing versioned migrations, foreign key constraints, tenant isolation checks, CSRF validation, and the full Lead-to-Cash lifecycle.
3. **Browser E2E Automation (`tests/browser-e2e.mjs`)**: Headless browser automation executing 22 critical user workflows across desktop and mobile viewports, capturing 20 high-resolution visual proof screenshots into `e2e-screenshots/`.

---

## 2. Running Unit & Integration Tests

Execute the Vitest suite:
```bash
npm test
```

### Coverage Highlights (`tests/integration.test.ts`):
- Fresh database initialization and schema migration tracking in `_migrations`.
- Migration idempotency (re-running migrations skips already applied scripts).
- Atomic Lead conversion to Contact, Company, and Deal.
- Deal stage transition history and duration calculation.
- Full Lead-to-Cash lifecycle: Quote → Order → Invoice → Partial Payment → Paid Invoice.
- Notification body column verification (ensuring regression fix persists).
- Executive Overview metrics (`wonAllTime` and `topCompanies` calculation).
- Stage-weighted revenue forecasting and AR aging schedule generation.
- Strict multi-tenant isolation (`tenant-a` vs `tenant-b`).
- CSRF protection rejection on `cross-site` fetch headers.

---

## 3. Running Browser E2E Automation

The browser E2E test runs against a live local instance or staging deployment:

1. Start the local server:
   ```bash
   npx vite --port 5174
   ```
2. In a separate terminal, execute the Playwright runner:
   ```bash
   node tests/browser-e2e.mjs
   ```

### Verified User Actions (22 Total Steps):
- **Step 1**: Opens application and renders Revenue Intelligence executive overview.
- **Step 2**: Navigates through 14 distinct routes (`/leads`, `/deals`, `/forecast`, `/contacts`, `/companies`, `/quotations`, `/proposals`, `/sales-orders`, `/invoices`, `/payments`, `/tasks`, `/team`, `/reports`).
- **Step 3**: Nested route refresh test (`/deals`) with state persistence.
- **Step 4**: Browser history navigation (Back/Forward across `/leads` and `/invoices`).
- **Step 5**: Global Command Palette (`Ctrl+K`) hotkey trigger and search execution.
- **Step 6**: Mobile viewport responsiveness (375x812 iPhone viewport rendering).
- **Step 7**: CPQ Quotation creation dialog and line-item computation.
- **Step 8**: Leads table interaction and Lead inspection drawer.
- **Step 9**: Commercial Invoices ledger and printable invoice drawer.
- **Step 10**: AI Deal Assistant drawer and deal health score rendering.

### Artifacts Captured:
All screenshots are saved into the `e2e-screenshots/` directory (`01_dashboard_overview.png` through `20_ai_deal_assistant.png`).
