# Environment

## Requirements

- Node.js ≥ 20.11 (the project runs on Node 24 in this environment).
- npm.
- Optional: a PostgreSQL 14+ server for production.

No native build tools are required for development: the database is PGlite (WASM).

## Variables

Copy `.env.example` to `.env` and adjust. Values are read by `server/config/env.ts`; numeric variables are parsed defensively so an empty or zero value falls back to the default.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | Enables dev origins and relaxed cookie flags |
| `PORT` | `4000` | API port |
| `APP_ORIGIN` | `http://localhost:5173` | Web origin allowed by CORS and the origin guard |
| `HOST` | `127.0.0.1` | API bind address; non-loopback values are refused |
| `ALLOW_PUBLIC_EXPOSURE` | `false` | Explicit override required to bind publicly (no sign-in exists) |
| `AUTOMATION_ENABLED` | `true` | In-process database scheduler, one tick per minute |
| `DATABASE_URL` | empty | When set, use PostgreSQL instead of PGlite |
| `PGLITE_DIR` | `.data/pglite` | Embedded database directory |
| `STORAGE_DRIVER` | `local` | File storage driver |
| `STORAGE_DIR` | `.data/files` | Local upload directory |
| `UPLOAD_MAX_BYTES` | `26214400` | Maximum upload size |
| `ENCRYPTION_SECRET` | empty | Key material for AES-256-GCM secrets (AI keys) |
| `SEED_ADMIN_EMAIL` | `admin@essenziat.dev` | Seeded administrator |
| `SEED_ADMIN_PASSWORD` | `Essenziat!2026` | Legacy seed password; no sign-in uses it |
| `SEED_SAMPLE_DATA` | `true` | Seed the labelled sample workspace |
| `AI_PROVIDER` | `freebuff` | Provider label |
| `AI_BASE_URL` | `https://freebuff.com/api/v1/paid` | OpenAI-compatible endpoint |
| `AI_API_KEY` | empty | Server-side key; per-company keys override |
| `AI_MODEL` | empty | Provider default when empty |
| `AI_TIMEOUT_MS` | `60000` | Request timeout |
| `AI_MAX_OUTPUT_TOKENS` | `1200` | Output cap |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_FROM` | empty | Optional email delivery |

> **Note on Vite:** `vite.config.ts` ignores a non-numeric or zero `PORT` (the Freebuff runner exports `PORT=0`). Set `API_PORT` to point the proxy at a non-default API port.

## Development commands (PowerShell)

```powershell
npm install
npm run db:migrate
npm run db:seed          # or: npm run db:seed:empty
npm run dev              # API 4000 + web 5173
```

Individual processes:

```powershell
npm run dev:server
npm run dev:client
```

Checks:

```powershell
npm run typecheck
npm test
npm run build
```

## Production

```powershell
$env:NODE_ENV="production"
$env:DATABASE_URL="postgres://user:pass@host:5432/essenziat"
$env:APP_ORIGIN="https://app.example.com"
$env:ENCRYPTION_SECRET="<32+ random bytes, base64>"
$env:SEED_SAMPLE_DATA="false"
npm ci
npm run db:migrate
npm run build
npm start
```

Serve `dist/` from a static host or reverse proxy and forward `/api` and `/files` to the API. Use HTTPS so the session cookie is sent with `Secure`.

`npm start` runs the TypeScript server through `tsx`; for a compiled deployment run `npx tsc -p tsconfig.json` and point Node at the emitted entry, or keep `tsx` in production as this project does.

Production starts in the same login-free mode. Keep it behind a private network or an authenticating reverse proxy; `ALLOW_PUBLIC_EXPOSURE` only disables the bind guard, it adds no security.

## Files and secrets

- Uploaded files live under `STORAGE_DIR` and are served from `/files/:key` with an access check.
- `.env`, `.data/` and `dist/` are git-ignored. Never commit keys.
- AI keys: environment or the encrypted per-company setting. Integration configuration explicitly rejects keys/secrets/tokens.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| API starts on a random port | `PORT` was empty or `0`; the config now falls back to 4000 |
| `PGlite RuntimeError: Aborted()` | Corrupt local data directory (forced stop or concurrent process). Stop the API, move `.data/pglite` aside, run `npm run db:migrate` and `npm run db:seed` |
| API refuses to start with a HOST error | Non-loopback binding without `ALLOW_PUBLIC_EXPOSURE=true`; keep `HOST=127.0.0.1` |
| Vite proxy `EADDRNOTAVAIL` | Proxy targeted port 0; fixed by validating `PORT` in `vite.config.ts` |
| `Missing permission: collaboration.view` | Older database; the current routes use `documents.view` — re-run migrations and restart |
| Uploads rejected | Exceeds `UPLOAD_MAX_BYTES` or unsupported MIME; check the server log |
| AI test returns 503 | No key configured — expected until one is set |
