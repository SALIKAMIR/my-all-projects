# ESSENZIAT REVENUE OS — Known Limitations & Operational Considerations

This document transparently records architectural trade-offs, operational boundaries, and documented limitations of the current release.

---

## 1. Rate Limiting Across Cloudflare Worker Isolates

- **Behavior**: The built-in rate limiter is implemented as an in-memory sliding window cache inside the Cloudflare Worker isolate.
- **Limitation**: Cloudflare Workers dynamically spin up and down across hundreds of worldwide edge datacenters. Memory is not shared across isolates. Therefore, an attacker hitting multiple global edge nodes concurrently may bypass isolate-local limits.
- **Production Recommendation**: For global DDoS or API brute-force protection, enable Cloudflare WAF Platform Rate Limiting in the Cloudflare dashboard, or store counters in Cloudflare KV / Durable Objects.

---

## 2. Payment Gateway vs Internal Ledger

- **Behavior**: The Invoices and Payments module provides a double-entry internal commercial ledger. Users record bank transfers, credit card payments, checks, and ACH tranches with reference numbers.
- **Limitation**: The system does not directly process credit card tokenization or webhook-driven Stripe charges. Payment recording represents an authoritative internal accounts receivable ledger, not an external automated gateway transaction.
- **Production Recommendation**: To enable automated credit card charging, implement a Stripe Checkout or Elements session mounted to `/api/sales/payments/checkout`.

---

## 3. AI Sales Assistant Provider Secrets

- **Behavior**: The AI Deal Assistant supports OpenAI (`OPENAI_API_KEY`) and Google Gemini (`GEMINI_API_KEY`).
- **Limitation**: In fresh development or local environments without third-party API keys configured, the assistant automatically switches to its deterministic heuristic engine.
- **User Transparency**: The UI displays an honest status badge ("Deterministic Heuristic Engine") so users are never misled into thinking a live LLM is responding when local rules are active.

---

## 4. File Attachment Storage (Cloudflare R2)

- **Behavior**: File storage bindings are configured for Cloudflare R2 with tenant-scoped access verification.
- **Limitation**: Max upload payload size per file is bounded to 10 MB in the current API handler to preserve edge memory limits.
- **Production Recommendation**: For multi-gigabyte contract archives or video recordings, use direct browser-to-R2 pre-signed multipart uploads.

---

## 5. Localhost Cross-Origin Header Defaults

- **Behavior**: Mutation endpoints require `Sec-Fetch-Site` validation.
- **Limitation**: When testing with custom curl or automated scripts outside standard browsers, explicit `Sec-Fetch-Site: same-origin` or matching `Origin` headers must be passed to satisfy the CSRF protection middleware.
