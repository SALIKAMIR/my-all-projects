# Production Disaster Recovery & Operational Runbook
**Platform:** Level 5 Production Enterprise SaaS CRM  
**Target Architecture:** Cloudflare Workers, Cloudflare D1 (SQLite), Cloudflare R2  
**Effective Date:** 2026-11-12  

---

## 1. Objectives: RPO & RTO

* **Recovery Point Objective (RPO):** < 1 Hour.
  * *Database:* Cloudflare D1 automated hourly snapshots + manual snapshot endpoints `/api/backup/export`.
  * *Files & Documents:* Cloudflare R2 bucket with object versioning enabled.
* **Recovery Time Objective (RTO):** < 15 Minutes.
  * Instant rollback capability via Cloudflare Worker version deployments (`wrangler rollback`) or immediate staging restore scripts.

---

## 2. Emergency Incident Response Matrix

| Incident Type | Severity | Immediate Mitigation Action | Runbook Step |
| :--- | :--- | :--- | :--- |
| **Worker Deployment Failure** | Critical (P0) | Rollback worker deployment to previous release tag | Section 3.1 |
| **Database Corruption / Data Loss** | Critical (P0) | Restore D1 from latest automated hourly snapshot or verified JSON backup | Section 3.2 |
| **R2 Storage Loss / File Missing** | High (P1) | Recover object from R2 Versioning or reload attachment archive | Section 3.3 |
| **Cross-Tenant Access Alert** | Critical (P0) | Revoke tenant session, verify `owner_sub` clause, deploy hotfix | Section 3.4 |
| **Rate Limit / Denial of Service** | Medium (P2) | In-memory sliding-window limiter auto-throttles; adjust Cloudflare WAF rule | Section 3.5 |

---

## 3. Operational Recovery Procedures

### 3.1 Worker Deployment Rollback
```bash
# View deployment history
npx wrangler deployments list

# Rollback worker to previous stable deployment version
npx wrangler rollback <DEPLOYMENT_ID>
```

### 3.2 Database Restoration from JSON Snapshot
1. Retrieve verified JSON archive from `/api/backup/export?format=json` or automated storage backup.
2. If D1 is corrupted, execute table re-initialization:
   ```bash
   npx wrangler d1 execute <DATABASE_NAME> --command "PRAGMA foreign_keys = ON;"
   ```
3. Use the restore utility script to repopulate tables with atomic transactions per entity.

### 3.3 Cloudflare R2 Object Retention & Cleanup
* Files deleted in CRM automatically trigger R2 bucket object deletions (`files.delete` and `deals.delete`).
* Orphaned file audit: Query `SELECT key FROM files` vs R2 bucket list to identify any discrepancies.

### 3.4 Multi-Tenant Boundary Enforcement
* Every SQL query MUST bind `owner_sub = ?` or equivalent workspace tenant identifier.
* Never pass `owner_sub` from request body or query parameter; extract solely from validated session `c.get('user').sub`.

### 3.5 Secret Rotation Runbook
* Rotate `FREEBUFF_CLIENT_ID` and keys in Cloudflare Worker secrets:
  ```bash
  npx wrangler secret put FREEBUFF_CLIENT_ID
  ```

---

## 4. Health Checks & Observability
* **Liveness & Readiness Endpoint:** `GET /api/health`
  * Response: `{ ok: true, status: "operational", timestamp: 1731432000000 }`
* **Public Auth Status:** `GET /api/auth/status`
  * Checks database binding availability and storage readiness.
