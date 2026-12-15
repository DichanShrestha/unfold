# Onboarding Builder

A design-first platform for building interactive product onboarding: pick real
elements in your app, attach steps, and publish flows that run inside your own
product — no CSS or JavaScript required.

**Status: Milestone 2 slice (picker proof of concept).** Google sign-in through
Supabase, workspace and project creation with three environment keys, and an
SDK-only picker that runs inside the demo app: hover, click, ranked selector,
persisted draft step. The flow builder, publishing and the delivery runtime are
next. See `docs/roadmap.md`.

## Repository layout

```
apps/web         Dashboard + delivery API (Next.js 16, Tailwind 4, shadcn/ui, Prisma 7)
apps/demo        Acme Studio — a small SaaS used as the customer's app
packages/schemas Shared Zod contracts for flows, events, identity, picker
packages/runtime Framework-independent runtime (route matching, selector ranking)
packages/picker  In-app element picker: overlay, capture, ranked selectors, no extension
packages/ui      shadcn/ui primitives, dashboard only
docs             Architecture, roadmap, risks, ADRs
```

## Requirements

- Node.js 20.19+
- PostgreSQL (local, or a Supabase project)
- npm 10+ (workspaces)

## Getting started

```bash
npm install
cp apps/web/.env.example apps/web/.env   # then edit the two URLs
createdb onboarding_builder_dev          # if using local Postgres
npm run db:migrate -- --name init        # creates tables
npm run dev                              # dashboard on http://localhost:3000
npm run dev:demo                         # demo app on http://localhost:3001
```

Prisma 7 does not read `.env` on its own; `prisma.config.ts` loads
`dotenv/config` explicitly. `DATABASE_URL` is the runtime (pooled) connection,
`DIRECT_URL` is used by the CLI for migrations.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dashboard on port 3000 |
| `npm run dev:demo` | Demo app on port 3001 |
| `npm run typecheck` | TypeScript across all workspaces |
| `npm run lint` | ESLint across all workspaces |
| `npm run build` | Build both apps |
| `npm run db:generate` | Regenerate the Prisma client |
| `npm run db:migrate` | Create/apply a dev migration |
| `npm run db:deploy` | Apply migrations (CI/production) |
| `npm run db:studio` | Open Prisma Studio |
| `npm run verify:isolation` | Two-account tenant isolation check against the real DB |
| `npm run verify:picker` | Picker session scope, expiry, single use and selector fallback |

## Verify the foundation

- `http://localhost:3000` — public overview with live environment checks.
- `http://localhost:3000/api/health` — JSON health endpoint; `200` when the
  schema is current, `503` when the database is unreachable or incomplete.
- `http://localhost:3000/login` — "Continue with Google". A first-time account
  lands on `/onboarding` to create a workspace, then `/dashboard` to create
  projects. No passwords are involved.
- `http://localhost:3001` — demo workspace: overview, new project, integrations.
  It includes stable `data-tour` attributes, SPA navigation, one deliberately
  full-page-load link, and a target that renders 900ms after hydration.
- Project page → **Open picker in demo** — sends the browser to the demo with a
  30-minute, single-use picker session. Hover to highlight, click to save a
  draft step, then read it back under **Draft tour**. Both apps must be running.

## Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Pooled Postgres URL used by the app |
| `DIRECT_URL` | Direct/session URL used by Prisma migrations |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` also accepted) |
| `NEXT_PUBLIC_DEMO_URL` | Link target for the dashboard's "demo app" button |
| `ALLOW_DEV_AUTH`, `DEV_AUTH_EMAIL`, `DEV_AUTH_PASSWORD` | Local-only session seam for automation; 404 in production |

## Documentation

- `docs/architecture.md` — system shape, boundaries, data model, publishing.
- `docs/roadmap.md` — milestones and acceptance criteria.
- `docs/risks.md` — technical risks and open decisions.
- `docs/database.md` — what is actually connected, and how to finish Supabase.
- `docs/testing.md` — how to drive the authenticated app locally without Google.
- `docs/decisions/` — architecture decision records.

## Notes

- The picker is SDK-only. There is no Chrome extension; this is a deliberate
  reversal of the original brief (ADR 0002). The session handoff uses a URL
  fragment capability, not `postMessage` (ADR 0008).
- `packages/*` currently export TypeScript source directly. Publishable bundles
  are deferred until the runtime exists in a form worth shipping.
