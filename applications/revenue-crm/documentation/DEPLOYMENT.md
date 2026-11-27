# ESSENZIAT REVENUE OS — Production Deployment Guide

This guide details the procedure for provisioning, building, migrating, and deploying ESSENZIAT REVENUE OS to Cloudflare Workers, Cloudflare D1, and Cloudflare R2.

---

## 1. Prerequisites

- Node.js 20+ / 22+ / 24+ LTS
- Cloudflare Account with Workers Paid or Free plan
- Cloudflare Wrangler CLI (`npm i -g wrangler`)
- Authenticated Wrangler session (`npx wrangler login`)

---

## 2. Cloudflare D1 Database Provisioning

1. Create the production D1 database:
   ```bash
   npx wrangler d1 create essenziat-crm-db
   ```
2. Note the generated `database_id` and update `wrangler.json`:
   ```json
   "d1_databases": [
     {
       "binding": "DB",
       "database_name": "essenziat-crm-db",
       "database_id": "<your-database-id>"
     }
   ]
   ```

---

## 3. Authoritative Schema Migrations

The platform uses versioned migrations in the `migrations/` directory.

### Option A: Automatic In-Worker Migrations (Recommended)
On worker startup or initial request, `src/worker/db.ts:ensureSchema` verifies and applies unapplied migrations tracked in the `_migrations` table automatically.

### Option B: Manual Remote CLI Execution
To execute migrations directly via Wrangler prior to deployment:
```bash
npx wrangler d1 execute essenziat-crm-db --remote --file=migrations/0001_initial_schema.sql
npx wrangler d1 execute essenziat-crm-db --remote --file=migrations/0002_invoices_and_payments.sql
npx wrangler d1 execute essenziat-crm-db --remote --file=migrations/0003_indexes_and_integrity.sql
```

---

## 4. Cloudflare R2 Storage Provisioning (Optional)

If file attachments and contract storage are enabled:
1. Create the R2 bucket:
   ```bash
   npx wrangler r2 bucket create essenziat-files
   ```
2. Update `wrangler.json`:
   ```json
   "r2_buckets": [
     {
       "binding": "FILES",
       "bucket_name": "essenziat-files"
     }
   ]
   ```

---

## 5. Environment Secrets Configuration

Configure required production secrets via Wrangler:
```bash
# Authentication (if using Freebuff Auth)
npx wrangler secret put FREEBUFF_CLIENT_ID
npx wrangler secret put FREEBUFF_CLIENT_SECRET

# AI Deal Assistant (Optional — falls back to heuristic engine if omitted)
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put GEMINI_API_KEY
```

---

## 6. Build and Deploy

1. Verify TypeScript types:
   ```bash
   npm run typecheck
   ```
2. Run test suites:
   ```bash
   npm test
   ```
3. Compile production client assets and worker bundle:
   ```bash
   npm run build
   ```
4. Deploy to Cloudflare Workers:
   ```bash
   npx wrangler deploy
   ```

---

## 7. Post-Deployment Verification

1. Health Check:
   ```bash
   curl -i https://<your-worker-subdomain>.workers.dev/api/health
   # Expected: HTTP 200 { "status": "ok", "service": "essenziat-revenue-os" }
   ```
2. Initial Tenant Provisioning:
   - Navigate to `https://<your-worker-subdomain>.workers.dev` in a web browser.
   - The workspace will automatically initialize and seed the enterprise demo dataset.
