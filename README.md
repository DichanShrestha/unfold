# Onboarding Builder

A design-first platform for building interactive product onboarding: pick real
elements in your app, attach steps, and publish flows that run inside your own
product — no CSS or JavaScript required.

**Status: Milestone 7 (preview and concurrency).** Google sign-in through
Supabase, workspace and project creation with three environment keys, an
SDK-only picker that saves ranked selectors, a published-flow runtime (spotlight
tooltips, two-route journeys, reload resume, pause on browser history), version
history with rollback, per-step analytics, a flow editor for copy, placement,
ordering and deletion, steps that complete on a target click, a host-app event
or a route, and a draft preview that runs the real runtime before publishing
without writing a version. See `docs/roadmap.md`.

## Repository layout

```
apps/web         Dashboard + delivery API (Next.js 16, Tailwind 4, shadcn/ui, Prisma 7)
apps/demo        Acme Studio — a small SaaS used as the customer's app
packages/schemas Shared Zod contracts for flows, events, identity, picker
packages/runtime Framework-independent runtime SDK: fetch, route match, spotlight, run state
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
cp apps/demo/.env.example apps/demo/.env.local   # then paste the development public key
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
| `npm run verify:delivery` | Delivery/CORS, active-version rollback, event ingestion, funnel math and run-state guards |
| `npm run verify:builder` | Draft step ordering, delete compaction, cross-flow refusal, the completion-rule publish contract and the stale-save guard |
| `npm run verify:preview` | Preview capability scope, origin, expiry, draft-vs-published content and HTTP contract |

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
- Project page → **Edit steps** — renames the flow, edits each step's copy,
  placement, progress label and completion rule, moves steps up/down, deletes
  one, and previews the draft in the demo. Every save is draft-only; publish to
  update the live tour.
- Project page → **Publish** — snapshots the draft into an immutable
  `flow_versions` row and points live traffic at it. **Make live** on an older
  version rolls back by moving that pointer; it never rewrites history.
  **Delivery and origins** edits the exact origins the runtime may load from
  (`http://localhost:3001` for the demo).
- The **Live funnel** card shows started/completed/dismissed runs and per-step
  viewed/completed/skipped/missing for the version that is live, with a tab per
  environment. Numbers are version- and environment-scoped and best-effort: a
  blocked beacon loses events, it does not break the tour.
- `http://localhost:3001` with a published flow and the demo's runtime key set
  shows the tour: Back/Next/Finish, cross-route steps, reload resume, pause on
  browser back, and a missing-target card. Open a picker session instead and the
  runtime stays off.

## Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Pooled Postgres URL used by the app |
| `DIRECT_URL` | Direct/session URL used by Prisma migrations |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` also accepted) |
| `NEXT_PUBLIC_DEMO_URL` | Link target for the dashboard's "demo app" button |
| `NEXT_PUBLIC_ONBOARDING_KEY` | Demo app only: development environment public key |
| `NEXT_PUBLIC_ONBOARDING_API_ORIGIN` | Demo app only: dashboard origin serving `/api/sdk/flows` |
| `ALLOW_DEV_AUTH`, `DEV_AUTH_EMAIL`, `DEV_AUTH_PASSWORD` | Local-only session seam for automation; 404 in production |

## Documentation

- `docs/architecture.md` — system shape, boundaries, data model, publishing,
  delivery, ingestion and analytics.
- `docs/roadmap.md` — milestones and acceptance criteria.
- `docs/risks.md` — technical risks and open decisions.
- `docs/database.md` — what is actually connected, and how to finish Supabase.
- `docs/testing.md` — how to drive the authenticated app locally without Google.
- `docs/decisions/` — architecture decision records.

## Notes

- The picker is SDK-only. There is no Chrome extension; this is a deliberate
  reversal of the original brief (ADR 0002). The session handoff uses a URL
  fragment capability, not `postMessage` (ADR 0008).
- The runtime has no React or Next.js dependency. It injects inline-styled DOM
  nodes from `packages/runtime` and is started by a small client component in
  the demo (`RuntimeBridge`).
- Published flows are public content. The environment key selects a project and
  the origin allow-list keeps tours from running on other sites; neither is an
  authentication secret (ADR 0009). The same key/origin pair may submit
  anonymous events (ADR 0011); analytics is not a billing record.
- A step completes on a Next button, a click on its highlighted target, a host
  app event (`project_created` in the demo) or reaching a route; publishing
  rejects an incomplete rule (ADR 0013).
- `flows.active_version_id` is what customers receive. Rollback is a pointer
  change, not a new snapshot (ADR 0010).
- Builder actions edit drafts only. `flow_versions` is append-only, and
  `flow_steps` positions are unique, so reordering swaps under a transaction
  (ADR 0012). Each form carries the `updatedAt` it rendered, so a second editor
  is refused instead of silently overwriting (ADR 0014).
- **Preview draft** mints a 15-minute, origin-bound capability and opens the
  demo with the token in the URL fragment. The runtime fetches the draft,
  skips analytics, and the demo shows a preview banner (ADR 0014). Publishing
  is unaffected and no version is written.
- `packages/*` currently export TypeScript source directly. Publishable bundles
  and a measured KB budget are deferred until the runtime API stabilises.
