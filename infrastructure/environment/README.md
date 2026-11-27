# Environment configuration

## Where configuration lives

Each application owns its configuration and its own environment template:

```
applications/<app>/config/env.example     # documented variables, no real values
applications/<app>/.env                   # local only, git-ignored, never distributed
```

There is intentionally **no root `.env`**. A single shared environment file would let one
application's secret leak into another application's process, and the applications have
genuinely different requirements (Workers secrets vs PostgreSQL DSNs vs D1 bindings).

## Rules enforced by tooling

`node tooling/validation/validate-env.mjs` (part of `npm run validate` in `tooling/`):

1. A real environment file in an application is only accepted when that application's
   `.gitignore` excludes it. Anything else fails validation, because an un-ignored
   `.env` is one `git add .` away from publishing credentials.
2. Every variable an application reads through `process.env` / `import.meta.env` must
   appear in its `config/env.example`, so a new deployment never discovers a missing
   variable at runtime. Operating-system variables (`USERPROFILE`, `PGHOST`, …) are
   ignored.

Current state: 11/11 applications ship `config/env.example`; two local environment files
exist (`infrastructure-os/.env`, `restaurant-management/.env.local`) and both are
git-ignored and excluded from export bundles.

## Secrets

- No production password, API key or signing secret is stored in source.
- Application code either requires the value explicitly (`SESSION_SECRET`,
  `SEED_ADMIN_PASSWORD`, `DEMO_SEED_PASSWORD`, `ESENZIAT_AUTH_SECRET`) or refuses to start
  in production without it.
- Development auth is separate from production auth: loopback-only fallbacks are gated on
  an explicit flag or a loopback peer address and cannot activate in production.
