# ESSENZIAT WORKFORCE OS

Unified HRM + Project Management platform (monorepo: `@essenziat/shared`, `@essenziat/server`, `@essenziat/client`).

## Stack
- Frontend: React 18, Vite 5, Tailwind CSS 3, React Router 6, TanStack Query-ready, Zustand.
- Backend: Node.js, Express 4, PostgreSQL (optional) or durable file store, WebSocket.
- Shared: Zod contracts and enums.

## Development
```bash
npm install
npm run build --workspace=@essenziat/shared
npm run dev --workspace=@essenziat/server   # http://localhost:5000
npm run dev --workspace=@essenziat/client  # http://localhost:5173
```

## Environment
Copy `.env.example` to `.env` in the repo root or `packages/server`. Key vars: `JWT_SECRET`, `DATABASE_URL`, `AI_API_KEY`.

## Routing
The client uses URL-based routing. Routes: `/dashboard`, `/employees`, `/departments`, `/attendance`, `/leave`, `/payroll`, `/recruitment`, `/projects`, `/tasks`, `/kanban`, `/timesheets`, `/approvals`, `/notifications`, `/chat`, `/ai`, `/reports`. Deep links and refresh are supported.

## Tests
```bash
npm run build --workspace=@essenziat/shared
npm run test --workspace=@essenziat/server
```
12 tests currently pass (payroll calculations, RBAC, tenant isolation, backend workflows).

## Demo credentials
- Email: `salikamir12214@gmail.com`
- Password: `sabbalik12214`

## Notes
- If `DATABASE_URL` is unset, the server uses a durable JSON file store (`data-store.json`).
- AI is optional: without `AI_API_KEY`, `/ai` shows a clear unavailable state; no keys are exposed to the browser.
- Payroll calculations are estimates; verify with a qualified payroll auditor. Statutory filing integrations are not implemented.