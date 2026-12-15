# Architecture

## What exists today (Milestone 2 slice)

```
onboarding-builder/
├── apps/
│   ├── web/            Dashboard + delivery API (Next.js App Router)
│   └── demo/           A small customer-like SaaS used to test the product
├── packages/
│   ├── schemas/        Shared Zod contracts (flow, events, identity, picker)
│   ├── runtime/        Framework-independent runtime; pure helpers so far
│   ├── picker/         In-app element picker (overlay, capture, API client)
│   └── ui/             shadcn/ui primitives for the dashboard
└── docs/               This architecture, roadmap, risks, ADRs
```

Boundaries are enforced by convention and by imports, not by tooling yet:

| Package | May import | Must never import |
| --- | --- | --- |
| `apps/web` | `schemas`, `ui` | `runtime` internals, `demo` |
| `apps/demo` | `picker` (the SDK a customer would install) | `ui`, `schemas`, `runtime`, `web` |
| `packages/runtime` | `schemas` | React, Next.js, `ui`, `web` |
| `packages/picker` | `schemas` | React, Next.js, `ui`, `web` |
| `packages/ui` | React, Base UI | `web`, `runtime`, `picker` |
| `packages/schemas` | Zod | everything else |

`apps/demo` is the customer. It is intentionally styled differently from the
dashboard and has no shared theme, which is how we catch accidental CSS or
runtime leakage.

## Three surfaces

1. **Control plane — `apps/web`.** Authentication, workspaces, projects,
   environments, the flow builder, publishing, and the delivery API.
2. **Authoring surface — `packages/picker`.** An SDK-only picker. The dashboard
   redirects to the customer app with a single-use session id in the fragment;
   the picker highlights hovered elements, captures a click, and sends the
   ranked selection straight to the dashboard's picker API. There is no browser
   extension and no `window.opener` dependency (ADR 0008).
3. **Runtime — `packages/runtime`.** Loads published flows, resolves targets,
   renders steps, handles same-origin route transitions, and emits a narrow
   event stream.

## Accounts and sessions

Authentication is Supabase Auth, and **Google is the only sign-in method**
(ADR 0007). There are no passwords anywhere in the product:

1. `/login` posts a Server Action (`signInWithGoogle`).
2. The action checks the project's `/auth/v1/settings` first, so a disabled
   provider produces a readable message instead of Supabase's raw JSON error.
3. `supabase.auth.signInWithOAuth({ provider: "google" })` writes the PKCE
   verifier to a cookie and returns the authorize URL; the action redirects to
   it.
4. Supabase runs the Google consent screen and returns a `code` to
   `/auth/callback`, which calls `exchangeCodeForSession` and sets the cookie
   session. Failures redirect to `/login?error=oauth|callback`.
5. Redirect target: `/dashboard`; a user without a workspace is sent on to
   `/onboarding`.

Session handling after sign-in:

- `@supabase/ssr` creates one client per request. `apps/web/src/proxy.ts`
  refreshes the session before rendering and redirects signed-out visitors away
  from `/dashboard` and `/onboarding`.
- Pages, layouts and Server Functions call `getClaims()`, which verifies the
  JWT (locally with asymmetric keys, at the auth server otherwise) and returns
  the `sub` claim as the user id.
- `apps/web/src/lib/auth.ts` is the data access layer for identity: it reads the
  session, rejects missing/unsigned claims, and mirrors the user into `users`
  using Google's `full_name`/`name` metadata as the display name.
- **The proxy is a convenience boundary, not the authorization layer.** Every
  page and action re-checks the session and the membership itself, because a
  matcher change can silently remove proxy coverage.

Our database never stores passwords, Google access tokens, or refresh tokens.
No service-role key is used anywhere: all database writes go through Prisma
with an explicit membership check, and the browser only ever receives the
public (publishable) key.

Trade-off: someone without a Google account cannot sign in. That is acceptable
for an internal-first tool; adding another method later means changing the
login panel and the provider list, not the tenancy model.

## Tenancy and authorization

`Organization` is the tenant. `Membership(userId, organizationId, role)` links
dashboard users to it.

`apps/web/src/lib/tenancy.ts` holds every tenant-scoped query and takes a
`userId`. Access is derived from the membership table inside the same query:

```ts
db.project.findFirst({
  where: { id: projectId, organization: { memberships: { some: { userId } } } },
});
```

A guessed project id from another organization therefore returns `null`
(rendered as 404) instead of data. `npm run verify:isolation` seeds two
independent accounts and asserts exactly that against a real database.

Milestone 1 has one workspace per user (the earliest membership). The model
supports several, and no query assumes only one.

## Identity model

End-user identity is **anonymous by default** and identified only on request
(ADR 0005):

- The runtime generates a random `anonymousId` per browser, scoped to one
  project/environment, and persists it locally.
- `identify(externalId, traits?)` attaches the customer's own user id as an
  opaque string. Traits are optional and explicit.
- `resetIdentity()` rotates the anonymous id and detaches the external id and
  traits on logout or account switch. It preserves the `EndUser` row so
  historical runs stay consistent, and never deletes flows.
- No email, IP, or other personal data is collected automatically.

`EndUser` exists in the schema now (`end_users`, unique on
`[environmentId, anonymousId]` and `[environmentId, externalId]`, plus a JSON
`traits` column) even though audience targeting is a later milestone.

Contracts live in `packages/schemas/src/identity.ts`.

## Flow authoring and publishing

Drafts are relational (`flows`, `flow_steps`) because a builder needs
per-step writes, ordering, and partial updates. Publishing serialises the
current draft into an immutable `flow_versions.definition` JSON document,
validated against `publishedFlowDefinitionSchema`.

The runtime only ever reads published versions. Editing a live flow therefore
cannot change a run that is already in progress, and rolling back is a pointer
change rather than a data migration. A draft that cannot be validated cannot be
published.

## Picker sessions

The picker is a capability flow, not a login:

1. The project page's Server Action checks membership, then creates a
   `PickerSession` row: random id, development environment (falling back to the
   first), the project's oldest draft flow (created on demand), the demo origin,
   the dashboard origin, and a 30-minute expiry.
2. The browser is redirected to
   `<demo>/#onboarding_picker=<id>&dashboard_origin=<origin>`. The fragment is
   not sent to the demo server, `Referer`, or access logs.
3. `PickerBridge` in the demo starts the overlay. `GET
   /api/picker/sessions/:id` returns the scope, and `POST …/selection` persists
   one step and marks the session consumed in the same transaction.
4. CORS is allowed only for the recorded demo origin, with no credentials. The
   dashboard cookie never reaches the customer origin; the session id is the
   only credential.
5. The capability is remembered in `sessionStorage` for the rest of its life,
   so a full-page navigation on the customer site keeps the pick alive. Save,
   Cancel, Esc and Close clear it.

Selector generation happens in the customer page (`packages/picker`): the click
becomes ranked candidates, the best unique one is stored, and
`targetMetadata` keeps the full candidate list plus the element description and
health for later fallback and diagnostics. `packages/runtime` already exports
`resolveTarget`, which walks that list in ranked order.

## Multi-route journeys

Route rules compare `location.pathname` with one of three matchers: `exact`,
`prefix`, or `glob`. The runtime is same-origin by design in the first
version. Cross-origin journeys are deferred because they require a different
session-continuity model.

**Browser back/forward pauses; it never replays** (ADR 0006):

- The current step and the completed-step list are preserved.
- The run becomes `paused` with `pausedReason: "browser_history"` and stops
  rendering. The user gets an explicit **Resume** action.
- Previous/Next inside the tour are intentional step navigation and do not
  pause the run.
- Navigation the tour initiates keeps the run active.
- A completed flow never restarts because of a history change.

The executable contract is `packages/runtime/src/run-state.ts`
(`pauseRun`, `resumeRun`, `shouldAutoResume`, `canStartFlow`); the persisted
shape is `flowRunStateSchema` (`status`, `pausedReason`, `completedStepIds`,
`expiresAt`, `lastRoute`).

## Selector strategy

The picker captures an ordered list of candidates, not a single CSS path:

1. `data-onboard`
2. `data-testid` / `data-test` / `data-cy` / `data-qa` / `data-tour`
3. stable `id`
4. `role` + `aria-label`
5. stable classes
6. positional path (last resort)

Uniqueness at capture time is recorded, and the score reflects it. The runtime
tries candidates in ranked order, so a renamed test ID degrades to a semantic
selector instead of breaking the step outright. Hashed and utility class names
are rejected rather than stored.

## Data model

Milestone 1 schema (`apps/web/prisma/schema.prisma`):

- `User` (id = Supabase `sub`) → `Membership` → `Organization`
- `Organization` → `Project` → `Environment`
- `Project` → `Flow` → `FlowStep` (draft) / `FlowVersion` (published snapshot)
- `Environment` → `EndUser` (anonymous id + optional external id + traits)
- `PickerSession` → one environment, one flow, one dashboard origin, 30-minute
  expiry, `consumedAt` for single use

Each `Environment` has a public key and `allowedOrigins`. Public keys identify
an environment; they do not authorise writes. Rotation and origin editing are
not part of this milestone.

Still deferred: `FlowRun`, `FlowEvent`, activation rules, theming, and billing.

## Rendering and caching

`apps/web` uses Next.js 16 Cache Components. Anything that reads the session or
the database sits inside a `<Suspense>` boundary and streams in; the shells
around it prerender. The health endpoint calls `connection()` before touching
the database so `next build` never needs a live database, and `getAuthUser()`
does the same before `getClaims()` because Supabase's client reads `Date.now()`
to check expiry — an unstable value under partial prefetching.

## Database and connections

- `DATABASE_URL` — connection used by the app through `@prisma/adapter-pg`.
  On Supabase, a session pooler URL (port 5432) works; the transaction pooler
  (port 6543 with `?pgbouncer=true`) is the recommended serverless target.
- `DIRECT_URL` — optional migration connection. Prisma CLI falls back to
  `DATABASE_URL` when it is unset.

Prisma 7 specifics: `prisma-client` generator with an explicit output
(`apps/web/src/generated/prisma`, git-ignored), datasource URL configured in
`prisma.config.ts`, driver adapter required, and `migrate dev` does not run
`generate` on its own — `predev`, `prebuild` and `pretypecheck` handle it.
