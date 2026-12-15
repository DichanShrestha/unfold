# Roadmap

Each milestone ends with something a non-technical founder can look at and a
technical reviewer can verify. No milestone starts before the previous one is
approved.

## Milestone 0 — Foundation ✅

Monorepo, two Next.js apps, shared contracts, Prisma + Postgres connectivity,
health endpoint, architecture and risk documentation.

**Acceptance criteria**

- `npm install` from a clean clone, `npm run typecheck` and `npm run build` pass.
- `apps/web` renders a status page backed by a real query.
- `GET /api/health` returns 200 with the live table count and 503 when the
  database is unreachable.
- `apps/demo` serves three routes with stable `data-tour` attributes, SPA
  navigation, one full-page reload link, and one delayed-rendering target.
- Migrations apply to a local Postgres database.

## Milestone 1 — Accounts and projects ✅ Verified

Supabase Auth (Google only), workspaces and projects, three environments per
project, and server-side authorization.

**Delivered**

- "Continue with Google" sign-in through Supabase OAuth (ADR 0007). The Server
  Action checks the provider is enabled, stores the PKCE verifier, and redirects;
  `/auth/callback` exchanges the code for a cookie session. Sign-out clears it.
- `proxy.ts` refreshes tokens and gates `/dashboard` and `/onboarding`.
- Workspace creation and project creation via Server Actions with Zod
  validation; every project gets development, staging and production
  environments with unique public keys.
- Tenant-scoped queries verified by `npm run verify:isolation` against the real
  database (two accounts, cross-tenant read returns `null`).
- Migrations applied to the linked Supabase project.

**Acceptance criteria**

- ✅ Sign-in is wired end to end: the button reaches Supabase's Google
  authorize endpoint with a PKCE challenge and the correct callback URL.
- ✅ Organization creation assigns the creator as `OWNER`.
- ✅ Project creation creates three environments with public keys.
- ✅ Server-side authentication and authorization on every dashboard route and
  action; the proxy is never the only check.
- ✅ Isolation verified programmatically with two accounts.
- ✅ Real Supabase migration verification (`prisma migrate deploy`).
- ✅ Google provider enabled in the Supabase project; `/auth/v1/settings`
  reports `google: true`.
- ✅ One full Google sign-in observed in a real browser (`/auth/callback?code=…`
  → `/dashboard 200`), and the whole authenticated path exercised with the
  local fixture session: `/onboarding` → workspace + `OWNER` → `/dashboard` →
  project → three environment keys → sign-out → `/dashboard` redirects to
  `/login`.

## Milestone 2 — Picker proof of concept 🟡 Slice shipped

The in-app picker on the Acme Studio demo: overlay, hover highlight, click
capture, session handshake, selector ranking, and a saved target. No extension.

**Delivered**

- `POST /dashboard/projects/[id]` mints a 30-minute, single-use `PickerSession`
  scoped to one environment and one draft flow, then redirects to the demo with
  the capability in the URL fragment (ADR 0008).
- `packages/picker` injects the overlay only when a session is present: hover
  highlight, selector preview, click capture, ranked candidates, health label,
  Esc/Cancel/Close, and a "Back to project" link. A no-session page is
  byte-for-byte unchanged.
- `GET /api/picker/sessions/:id` returns the scope and `POST …/selection`
  validates the Zod contract, enforces origin + single use, and appends the
  draft step in a transaction.
- The project page lists the draft tour with each step's selector, route and
  health, and links to a demo picker session.
- The demo remembers the capability in `sessionStorage` so a full-page
  navigation resumes the pick for the remaining session lifetime.
- `packages/runtime` exports `resolveTarget`, the ranked fallback walker the
  runtime will use.
- `npm run verify:picker` covers session scope, expiry, single use,
  cross-tenant refusal and selector fallback against the real database.

**Acceptance criteria**

- ✅ Opening the demo with a picker session highlights real elements on hover
  (`[data-tour="create-project"]` previews as the ranked product attribute).
- ✅ A selection round-trips, is validated, and is persisted against a draft
  step; the project page renders it immediately.
- ✅ A renamed element falls back to the next candidate at the resolver level
  (`verify:picker`); wiring it into the runtime is Milestone 3.
- ✅ The picker injects no visual change when no session is active.
- ✅ A full-page navigation mid-pick keeps the session and resumes the overlay
  on the next route (`/projects/new` in the demo).

**Not in this milestone:** editing/reordering steps, naming flows, publishing,
step copy, spotlights and the runtime overlay. Those stay behind Milestone 3 so
the picker is proven before a builder is designed around it.

## Milestone 3 — Runtime MVP

Published flow delivery, spotlight and modal steps, same-origin multi-route
continuity, completion conditions, and the event stream.

**Acceptance criteria**

- A three-step, two-route flow runs end to end in `apps/demo`.
- A full page reload mid-flow resumes at the correct step.
- A missing target shows a sensible fallback instead of a broken overlay.
- The runtime ships no React dependency and stays under the agreed KB budget.

## Milestone 4 — Publishing and analytics

Version history, rollback, activation rules, and honest per-step analytics
(viewed, completed, skipped, target missing).

**Acceptance criteria**

- Publishing creates an immutable version; rollback repoints traffic.
- Editing a draft never alters a live run.
- Funnel numbers match the event stream with no double counting.

## Deliberately deferred

Chrome extension, billing, AI generation, session replay, surveys, A/B tests,
cross-domain journeys, and enterprise permissions. Each has a documented reason
in `docs/risks.md`; none should be built to make a screen look complete.
