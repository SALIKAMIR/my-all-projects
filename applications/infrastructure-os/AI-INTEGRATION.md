# AI integration

## What it does

The assistant answers questions about the current workspace by sending a server-assembled context block and the user's question to an **OpenAI-compatible chat completions endpoint**. It is not a mock: when a key is configured, the answer comes from the provider; when it is not, the API returns an explicit error and the UI says so.

## Provider configuration

Resolution order (`resolveConfig`):

1. Per-company row in `ai_provider_settings` (encrypted key, base URL, model, timeout).
2. Server environment: `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_PROVIDER`, `AI_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`.

Defaults shipped in `.env.example`:

```
AI_PROVIDER=freebuff
AI_BASE_URL=https://freebuff.com/api/v1/paid
AI_API_KEY=
AI_MODEL=
```

`AI_MODEL` may be left blank; the adapter then uses the provider's default (and the diagnostics endpoint reports which model answered).

### Setting the key

- **Per company (recommended):** AI Assistant → Diagnostics → Configure. The key is encrypted with AES-256-GCM (`ENCRYPTION_SECRET`, or a documented development-derived secret) and stored in `ai_provider_settings.api_key_encrypted`. It is never returned by any endpoint; only a masked preview is exposed.
- **Server-wide:** set `AI_API_KEY` in `.env`. This applies to every company without its own key.

Never commit keys. `.env` is ignored by git.

## Request path

`POST /api/ai/chat`

```json
{ "message": "Summarise delivery risk", "conversationId": null, "projectId": "uuid-or-null" }
```

1. Permission `ai.view` is checked.
2. `buildAssistantContext` collects records the caller may access: project(s), task status and slippage, risks, milestones, financial summaries (finance permission only), quality findings and recent documents, with citation labels.
3. The last eight messages of the conversation (if any) are appended for continuity.
4. `chatCompletion` performs a single non-streaming request with the configured timeout.
5. The user message and the assistant answer are stored in `ai_messages`, with model, latency, usage and citations in metadata. Failures are audited as `ai.error` and returned with their real code.

Response:

```json
{
  "conversationId": "uuid",
  "message": "…",
  "model": "…",
  "latencyMs": 1234,
  "citations": [{ "label": "Project MBR-01", "detail": "12 tasks, 3 overdue" }],
  "contextUsed": true
}
```

## Diagnostics

`GET /api/ai/status` returns provider, base URL host, whether a key is configured and from which source, masked key, model, timeout, output limit, capability flags and last update.

`POST /api/ai/test` performs a real request and returns either `{ ok: true, modelRequested, latencyMs }` or HTTP 502 with `{ code, message, hint, provider, baseUrlHost }`. Typical codes:

| Code | Meaning |
| --- | --- |
| `ai_not_configured` (503) | No key from either source |
| `ai_unauthorized` | Provider rejected the key |
| `ai_rate_limited` (429) | Provider throttled the request |
| `ai_timeout` | Request exceeded `AI_TIMEOUT_MS` |
| `ai_model_not_found` | Configured model is unavailable |
| `ai_provider_error` | Non-2xx provider response, message surfaced |

There are **no retries and no fabricated answers**. If the provider fails, the conversation shows the error text.

## Capabilities and limits

- Chat completions only. Streaming is not implemented (the status payload states this).
- No tool/function execution: the assistant cannot read new data beyond the supplied context and cannot mutate records.
- One completion per request; no agent loops.
- Context is truncated to a bounded character budget; the response reports `contextUsed`.
- The assistant is advisory. All authoritative writes happen through normal permission-checked endpoints.

## Frontend

`src/features/ai/AssistantPage.tsx` provides chat, conversation list, deletion, suggestions for the selected project, citation display, diagnostics and the encrypted key form. When unconfigured it shows an amber notice and requests fail with the provider's message rather than a fake success.

## Verification status

- `GET /api/ai/status` returns `configured: false`, `keySource: none`, provider `freebuff`, host `freebuff.com` in this environment.
- Live completions were **not** tested because no key is configured. The diagnostics and error paths are implemented and were exercised only for the unconfigured response.
- To verify end to end: add a funded key in AI Assistant → Configure (or `AI_API_KEY`), run **Test connection**, then send a prompt on a project with data.
