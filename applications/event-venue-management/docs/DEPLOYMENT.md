# Deployment

## 1. Prerequisites

- Node.js 20.11+ (22 LTS recommended)
- PostgreSQL 16 (managed service recommended)
- A reverse proxy with TLS (Nginx, Caddy, Traefik or a platform load balancer)
- Persistent storage for uploaded documents
- A process supervisor (systemd, PM2, Docker, or the platform’s process manager)

## 2. Environment

Create `app/backend/.env` on the server (or inject the same variables through the platform’s secret store):

```dotenv
NODE_ENV=production
DATABASE_URL="postgresql://USER:PASSWORD@DB_HOST:5432/essenziat?schema=public&sslmode=require"
PORT=4000
APP_ORIGINS="https://app.your-domain.com"
APP_PUBLIC_URL="https://app.your-domain.com"
SESSION_COOKIE_NAME=essenziat_session
CSRF_COOKIE_NAME=essenziat_csrf
SESSION_TTL_DAYS=14
UPLOADS_DIR=/var/lib/essenziat/uploads
MAX_UPLOAD_MB=15
LOG_RESET_LINKS=false
EMAIL_PROVIDER=resend
RESEND_API_KEY=re_your_server_key
EMAIL_FROM="ESSENZIAT <no-reply@your-domain.com>"
SEED_DEMO_DATA=false
```

Notes:

- `APP_ORIGINS` is required in production and must contain the exact public origin(s), for example `https://app.your-domain.com` (no wildcard, no trailing slash). Startup fails closed if it is missing; the development localhost fallback is never used in production.
- `APP_PUBLIC_URL` is the canonical origin used in password-reset emails. It must be one of the `APP_ORIGINS` origins; it defaults to the first one.
- `EMAIL_PROVIDER=resend` enables password-reset and team-invitation email through Resend. Create a Resend API key, verify the sending domain, and set `EMAIL_FROM` to a sender on that domain. Keep `RESEND_API_KEY` in the host secret store, never in the repository or frontend bundle.
- `RESEND_API_URL` is optional and exists for the isolated test harness. Leave it unset in production, where it defaults to `https://api.resend.com`; non-loopback HTTP URLs are rejected in production.
- `UPLOADS_DIR` must exist, be writable by the API user and be backed up.
- `LOG_RESET_LINKS` is development-only and is ignored in production, so reset links are never returned or logged there. Without an email provider, production does not create reset tokens; configure email before exposing self-service reset.
- `SEED_DEMO_DATA` never seeds the demo workspace in production, even if a copied `.env` still sets it to `true`. The demo credentials and demo login shortcut are absent from production builds.
- Serve the app over HTTPS: the session cookie is `HttpOnly; Secure; SameSite=Lax` in production, and CSRF requires same-origin browser requests.
- Use a strong database password and TLS (`sslmode=require`). Keep PostgreSQL off the public internet.

## 3. Database

Create the database and application role, then apply the schema from a release build:

```bash
npm ci
npx prisma generate --schema app/backend/prisma/schema.prisma

# For a first deployment, create+review a migration locally and commit it:
#   npx prisma migrate dev --schema app/backend/prisma/schema.prisma --name init
# On the server apply committed migrations only:
npx prisma migrate deploy --schema app/backend/prisma/schema.prisma

# Apply PostgreSQL exclusion/CHECK constraints (idempotent):
npx tsx app/backend/scripts/apply-constraints.ts
```

Do **not** use `prisma db push` in production; it can drop data without a migration history. The demo workspace is never seeded in production.

## 4. Build and run

```bash
npm ci
npm run build
NODE_ENV=production npm run start:prod
```

`npm run build` compiles the API to `app/backend/dist` and the SPA to `app/frontend/dist`. The API serves the SPA for non-`/api` routes, so the whole product runs on one origin.

Run the process under systemd (example):

```ini
[Unit]
Description=ESSENZIAT Event & Venue Management OS
After=network.target postgresql.service

[Service]
Type=simple
User=essenziat
WorkingDirectory=/srv/essenziat/ESSENZIAT-EVENT-VENUE-MANAGEMENT-OS
EnvironmentFile=/srv/essenziat/ESSENZIAT-EVENT-VENUE-MANAGEMENT-OS/app/backend/.env
ExecStart=/usr/bin/node app/backend/dist/server.js
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/var/lib/essenziat/uploads

[Install]
WantedBy=multi-user.target
```

Or use a process manager / container platform. Keep at least one instance per CPU; the API is stateless apart from local uploads and the in-memory auth rate limiter.

## 5. Reverse proxy

Terminate TLS at the proxy and forward to the API port. Example Nginx:

```nginx
server {
    listen 443 ssl http2;
    server_name app.your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/app.your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.your-domain.com/privkey.pem;

    client_max_body_size 20m;

    location / {
        proxy_pass         http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name app.your-domain.com;
    return 301 https://$host$request_uri;
}
```

Set the public URL in `APP_ORIGINS` and, if using a custom proxy path, adjust the port. The app sets `trust proxy`, so client IPs are preserved for rate limiting and audit logs.

## 6. Verify the deployment

1. `GET https://app.your-domain.com/api/health` returns `{"ok":true,...}`.
2. The login page loads over HTTPS and assets return the correct content types.
3. Sign in with a real account; the session cookie is `HttpOnly`, `Secure`, `SameSite=Lax`.
4. Request a password reset, confirm the email arrives from `EMAIL_FROM`, open the link, set a new password, and confirm the old password no longer works and the link cannot be reused.
5. Invite a team member with a new address; confirm the invitation email arrives, the one-time password signs them in, and the response reports `inviteEmailSent: true` without returning the password. Then verify the fallback by making provider delivery fail or setting `EMAIL_PROVIDER=none` for a separate test account.
6. Create a venue, client and booking; confirm an overlapping booking is rejected with `409`.
7. Record a manual payment and fetch its receipt.
8. Upload a document; confirm it survives a process restart (persistent `UPLOADS_DIR`).
9. Check the audit log and notifications.

## 7. Backups and maintenance

- **Database:** daily encrypted logical backups (`pg_dump -Fc`) plus point-in-time recovery where available. Test restores regularly.
- **Uploads:** back up `UPLOADS_DIR` on the same schedule; it is not in PostgreSQL.
- **Retention:** sessions and reset tokens expire; prune expired rows periodically (login already clears expired sessions for the user).
- **Migrations:** take a backup before `prisma migrate deploy`; run constraints after schema changes.
- **Monitoring:** health endpoint, HTTP 5xx rate, database connections/latency, disk space for uploads, auth rate-limit rejections.

## 8. Scaling notes

- The API is horizontally scalable behind a load balancer, but move uploads to shared object storage and the auth rate limiter to Redis/shared storage first.
- Keep sessions in PostgreSQL (already shared) and use a managed PostgreSQL with connection pooling. Prisma’s pool size may need tuning per instance.
- Put a CDN in front of hashed static assets if traffic grows; `dist/assets` filenames are content-hashed.

## 9. Unconfigured integrations

These are intentionally not faked and must be configured before promising them to customers:

| Capability | Current state | To enable |
| --- | --- | --- |
| Operational notification emails | Booking, task, payment and weekly-digest preferences are stored, but those emails are not sent | Wire each template through the configured provider and honor preferences |
| Card payments | Not configured; payments are recorded manually | Add a payment processor with webhooks and server-side verification |
| Invoice PDFs | Not implemented; receipts are structured/printable | Add a PDF renderer and authenticated download route |
| Object storage | Local disk | Replace the document storage adapter with S3-compatible storage |
| AI features | None | Not part of this product scope |

## 10. Docker database (development / small deployments)

`infrastructure/docker-compose.yml` starts PostgreSQL 16 on port **55432** with a named volume:

```bash
docker compose -f infrastructure/docker-compose.yml up -d
docker compose -f infrastructure/docker-compose.yml logs -f postgres
```

For production, prefer a managed PostgreSQL service with automated backups, TLS and restricted network access.
