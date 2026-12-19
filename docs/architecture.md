# Architecture

## What exists today (Milestone 7)

```
onboarding-builder/
├── apps/
│   ├── web/            Dashboard + delivery API (Next.js App Router)
│   └── demo/           A small customer-like SaaS used to test the product
├── packages/
│   ├── schemas/        Shared Zod contracts (flow, catalog, events, identity, picker)
│   ├── runtime/        Framework-independent runtime SDK (fetch, route, spotlight, manual start)
│   ├── launcher/       In-app Help button, catalog panel and route suggestions
│   ├── picker/         In-app element picker (overlay, capture, API client)
│   ├── sdk/            Customer-facing `@mavcue/sdk` bundle (ESM, CJS, d.ts)
│   └── ui/             shadcn/ui primitives for the dashboard
└── docs/               This architecture, roadmap, risks, ADRs
```

Boundaries are enforced by convention and by imports, not by tooling yet:

| Package | May import | Must never import |
| --- | --- | --- |
| `apps/web` | `schemas`, `ui` | `runtime` internals, `demo` |
| `apps/demo` | `picker`, `runtime` (the SDKs a customer would install) | `ui`, `schemas`, `web` |
| `packages/runtime` | `schemas` | React, Next.js, `ui`, `web` |
| `packages/launcher` | `schemas`, `runtime` (types only) | React, Next.js, `ui`, `web` |
| `packages/picker` | `schemas` | React, Next.js, `ui`, `web` |
| `packages/sdk` | `schemas`, `runtime`, `launcher`, `picker` (bundled at build time) | `ui`, `web`, `demo` |
| `packages/ui` | React, Base UI | `web`, `runtime`, `picker`, `sdk` |
| `packages/schemas` | Zod | everything else |

`apps/demo` is the customer. It is intentionally styled differently from the
dashboard and has no shared theme, which is how we catch accidental CSS or
runtime leakage.

## Three surfaces

1. **Control plane — `apps/web`.** Authentication, workspaces, projects,
   environments, the flow builder, publishing, and the delivery API.
2. **Authoring surface — `packages/picker`.** An SDK-only picker. The dashboard
   redirects to the customer app with a short-lived session id in the fragment;
   the picker lets you select elements or parent sections, interact with the app
   and navigate routes, and sends each confirmed ranked selection straight to
   the dashboard's picker API. One session can append several draft steps.
   There is no browser extension and no `window.opener` dependency (ADR 0008).
3. **Runtime — `packages/runtime`.** `startRuntime()` fetches published flows
   from the delivery API, resolves targets, renders spotlight tooltips, keeps
   same-origin multi-route runs alive, and stores run state in `localStorage`
   (plus a short-lived `sessionStorage` flow cache for instant route changes).
   It depends on no React, Next.js or UI package. Cross-route steps can use an
   optional host `navigate`/`prefetch` hook (for example Next.js
   `router.push`/`router.prefetch`) for client-side transitions; without one
   it falls back to a full navigation. `start(flowId)` starts one published
   guide explicitly, enforces single-tour arbitration, and replays a
   completed or dismissed guide as a fresh run. The SDK also exposes an
   `onEvent` hook for observability.
4. **In-app Help launcher — `packages/launcher`.** A small, framework-free
   floating Help button and panel bundled by `@mavcue/sdk` (`install`) in live
   mode unless `launcher: false`. It lists published guides from the
   lightweight catalog, puts route-matching guides first (while keeping the
   rest available), updates on SPA navigation, and starts the chosen guide
   through the runtime with `source: "launcher"`. It is rendered in the host
   page rather than an iframe so tours can spotlight and scroll real elements.
   Its styles are namespaced `mvl-` in `#mavcue-launcher-styles`; it never
   interrupts an active tour and closes before starting one.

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
per-step writes, ordering, and partial updates. A flow also has an optional
short `description` (up to 280 characters) edited beside its name in the flow
editor and copied into every published snapshot. Publishing serialises the
current draft into an immutable `flow_versions.definition` JSON document,
validated against `publishedFlowDefinitionSchema`.

The runtime only ever reads published versions through the delivery API.
Publishing is append-only: each publish creates the next version, so earlier
snapshots stay intact and draft edits never alter them. A draft that cannot be
validated cannot be published.

`flows.active_version_id` selects the snapshot customers receive (ADR 0010).
Publishing writes the snapshot and moves the pointer in one transaction;
**Make live** moves the pointer back or forward without writing history. A
loaded document keeps the definition it fetched. A reload follows the pointer,
and if the stored step id is gone the runtime continues at the first
uncompleted step instead of restarting the tour.

## Builder and draft edits

The flow editor lives at
`/dashboard/projects/[projectId]/flows/[flowId]`. It renames the flow and edits
each draft step's title, body, placement, completion rule and presentation
settings, and it can move steps up/down or delete one (ADR 0012).

- **One form, one save.** `FlowStepsEditor` is a single controlled form over
  every step. Edits are local until **Save all changes**, which sends all
  fields in one `saveAllSteps` transaction: each step is re-validated, only
  changed rows are written, and every changed row carries its original
  `updatedAt` in a compare-and-swap `where` clause. A conflicting edit rolls
  the whole batch back with a readable error instead of half-saving. The save
  is a `SubmitButton` (spinner + toast), dirty steps are highlighted, and
  **Discard** resets local state. Move/delete actions are disabled while there
  are unsaved edits so the batch cannot be applied to a reordered list.
- Every action writes `flows` or `flow_steps`; `flow_versions` is untouched.
  Draft edits never reach live traffic until **Publish new version**. The
  Tours page marks live published flows as **In Help launcher** and shows the
  draft's short description in the editor and detail save action.
- The editor and the project's Tours page make draft-vs-live explicit: the
  page compares the normalized draft steps and flow name with the live
  `FlowVersion.definition` and shows an amber "Unpublished changes" notice
  (editor) and chip (Tours). The comparison is content-based, not
  `updatedAt`-based, so it clears immediately after publish with no race.
- The Tours page lists each draft step's title and body, or "No body copy yet",
  so copy can be reviewed without opening the editor.
- Step actions resolve the step through `flow → project → membership` in one
  query, so a guessed id from another workspace finds nothing.
- `flow_steps` is unique on `(flow_id, position)`. A swap parks the moved step
  on `-1`, moves the neighbour, then sets the moved step. Deletion renumbers
  the remainder `0..n-1` and touches `flows.updated_at`.
- Publishing from the editor calls the same `publishFlow` action as the project
  page, so the snapshot contract is identical. `toFlowStep` copies the draft
  `presentation` object into the snapshot (`backdrop`, `showArrow`,
  `dismissible`, labels, and `showProgress` defaulting to `true`).
- Step and name forms render the `updatedAt` (or the current name) they read.
  A save carrying an older stamp is refused instead of overwriting; `updateStep`
  puts the stamp in its `where` clause, so the check and the write are one
  compare-and-swap. Reorder and delete check then act inside their transaction
  (ADR 0014).

## Draft preview

**Preview draft** in the editor mints a `preview_sessions` capability and opens
`<app origin>/#onboarding_preview=<id>` in a new tab (ADR 0014). The app origin
is the first allowed origin of the most production-like environment that has
one, so a production dashboard never sends a customer to localhost.

| | Published delivery | Draft preview |
| --- | --- | --- |
| Credential | environment public key | 15-minute session UUID |
| Scope | every published flow in the environment | one draft flow |
| Authorized by | exact `Origin` allow-list | exact `Origin` recorded at creation |
| Reusable | n/a | yes, for its lifetime |
| Cache | `private, max-age=60` | `no-store` |
| Analytics | recorded | never sent |
| Writes a version | already published | no |

- The token is in the URL fragment, so it never reaches the customer app's
  server logs. The runtime sends it as a query parameter to `GET
  /api/sdk/preview` and strips it from the URL, keeping it in `sessionStorage`
  for the session.
- The response is a `mode: "preview"` document: one flow, the next version
  number a publish would create, and an expiry. Publishing and previewing share
  `buildPublishedDefinition`, so a draft that would fail to publish returns
  `422` with the same error.
- The runtime runs with `preview: { token }` instead of a project key, keys run
  state by token, and never queues events. The demo shows a preview banner with
  an Exit action; previewing a draft never touches a published version or a
  funnel.

## Completion rules

A step ends on exactly one rule (ADR 0013):

| Rule | Authored as | Enforced by |
| --- | --- | --- |
| `button` | default | the tooltip's Next/Finish button |
| `target_click` | target element from the picker | capture-phase click on the tracked element |
| `event` | `completionEvent` name | `handle.track(name)` or `CustomEvent("onboarding:event")` |
| `route_reached` | `completionRoute` path | a route change or page load that lands on the path |

- The three values live on `flow_steps` as draft columns and are copied into
  the published snapshot by `buildPublishedDefinition`.
- `flow.ts` refuses an event without a name, a click step without a target and
  a route rule that is missing, relative or equal to the step's own route.
  Publishing therefore fails with a readable error instead of shipping a step
  that can never complete.
- The runtime renders Back plus a hint for rule-based steps and no Next button,
  so a completion cannot be claimed by clicking through.
- `route_reached` is checked before the "step is on another route" pause in
  `evaluate()` and `watchPath()`. Reaching the destination is the goal; the
  pause rule still protects browser back/forward and ordinary link clicks for
  every other rule.
- `event` and `target_click` are matched against the current step only, so a
  stale dispatch or a second click is a no-op.

## Picker sessions

The picker is a capability flow, not a login:

1. The project page's Server Action checks membership, then creates a
   `PickerSession` row: random id, the selected environment (falling back to
   the first), the project's oldest flow (created on demand, reused after
   publish so picks keep landing in the same draft), the environment's first
   allowed origin, the dashboard origin, and a 30-minute expiry. If the
   environment has no allowed origin the action redirects back to Install with
   an actionable message instead of guessing a URL.
2. The browser is redirected to
   `<app origin>/#onboarding_picker=<id>&dashboard_origin=<origin>`. The
   fragment is not sent to the customer app's server, `Referer`, or access
   logs.
3. `PickerBridge` in the demo starts the overlay. `GET
   /api/picker/sessions/:id` returns the scope, and `POST …/selection` appends
   one step per confirmed pick in a transaction; the session stays reusable
   until it expires or is revoked.
4. CORS is allowed only for the recorded app origin, with no credentials. The
   dashboard cookie never reaches the customer origin; the session id is the
   only credential.
5. The capability is remembered in `sessionStorage` for the rest of its life,
   so a full-page navigation on the customer site keeps the pick alive. Save,
   Cancel, Esc and Close clear it.

Selector generation happens in the customer page (`packages/picker`): the click
becomes ranked candidates, the best unique one is stored, and
`targetMetadata` keeps the full candidate list plus the element description and
health for later fallback and diagnostics. `packages/runtime` exports
`resolveTarget`, which walks that list in ranked order; the runtime uses it, so
a renamed element falls back instead of breaking the step.

## Delivery and the runtime

The customer adds the SDK with a public environment key. That key is not a
secret: it selects the environment, and the request `Origin` must exactly match
one of the environment's allow-listed origins (ADR 0009).

1. `RuntimeBridge` starts `startRuntime({ projectKey, apiOrigin })` once the
   page is hydrated. It stays off while a picker session is active.
2. The SDK calls `GET <apiOrigin>/api/sdk/flows?key=…` with
   `credentials: "omit"`. The dashboard resolves the environment, checks the
   origin, and returns the active valid `flow_versions` snapshot of every
   `PUBLISHED` flow with `Vary: Origin`, no cookies, and a short private cache.
   If the pointer is null it falls back to the newest snapshot.
3. Delivery is cached in `sessionStorage` for two minutes per tab. When a full
   page load happens between tour routes, the SDK renders from that cache
   immediately and refreshes delivery in the background instead of blocking
   the first step on another network round trip.
4. The SDK matches `location.pathname` against the first step of each flow and
   starts the first eligible one, or resumes a stored run for the current route.
   Route changes are noticed through the Navigation API, DOM mutations and a
   slow polling fallback; a missing target on a newly mounted route is retried
   briefly so asynchronously rendered pages still receive the step.
5. Run state is persisted per `projectKey` + flow in `localStorage`, with a
   seven-day expiry and the browser origin recorded. A reload continues the
   same step; browser back/forward pauses it; a finished or dismissed run is
   never chosen again.
6. Cross-route steps call the optional host `navigate` hook with the next route
   while the runtime prefetches it (`prefetch`) ahead of the click, so a tour
   in Next.js or another SPA moves routes without reloading the app. Without a
   hook, the runtime falls back to tour-initiated `location.assign`; the run
   state and flow cache survive the reload, so the next step still appears
   promptly.

CORS here protects customers from tours executing on the wrong site; it is not
a confidentiality boundary. Published flow definitions are public content, and
a non-browser client can forge an `Origin`.

### Runtime UI

All runtime visuals are namespaced `mvc-` and injected as one scoped
`<style id="mavcue-runtime-styles">` stylesheet on first mount, ref-counted
across instances and removed when the last runtime is destroyed, so nothing
lingers after the tour, preview or picker ends. The rules reset the properties
host apps commonly set globally (button appearance, heading margins,
`box-sizing`, text alignment) so the card renders consistently inside any
customer product.

- **Tooltip card:** flow-name eyebrow, `Step N of M` badge, optional preview
  badge, thin progress bar (`presentation.showProgress`), title, body, and a
  footer with Back/Next or the completion hint. The card is focusable and
  focused with `preventScroll` when it opens; close is `×` or Escape when the
  step is `dismissible`.
- **Placement:** `top`/`bottom`/`left`/`right`/`center` as authored. `auto`
  tries below, above, right then left and falls back to the side with room
  when a tall target (form, table) leaves no vertical space, instead of
  clamping the card over the element it explains. The arrow follows the chosen
  side and is hidden when `showArrow` is false or placement is `center`.
- **Backdrop:** `presentation.backdrop` selects `none` (outline + glow only),
  `soft` (default) or `strong` spotlight dimming and overlay scrim. Centered
  welcome/missing cards share the same backdrop variants.
- **Rule-based completion:** non-button steps show a callout ("Waiting for the
  app event…", "Click the highlighted element to continue.", "Continue to
  /path to finish this step.") and no Next button.
- **Missing target and paused states:** missing targets retry briefly, then
  render a centered card on the shared backdrop; a paused run shows a
  dismissible bottom-left pill with Resume. Both use the same `mvc-` card and
  button styles.
- **Motion:** `prefers-reduced-motion` disables the pop/pulse/transition
  animations.

### Help catalog and manual starts

`GET /api/sdk/catalog?key=<publicKey>` is the launcher's read model. It uses
the same environment-key lookup, exact-origin allow-list, CORS headers and
`delivery-gate` entitlement/usage check as flow delivery. It returns only the
published guides' summary fields (`flowId`, `title`, optional `description`,
`version`, `stepCount`, unique step `routes`, `estimatedMinutes`,
`publishedAt`) — never steps, selectors or target metadata. Drafts and
unpublished versions are excluded, and publishing/unpublishing is reflected on
the next read because there is no separate cache.

`packages/runtime` exposes `handle.start(flowId, { source? })`. It refuses
unknown or unpublished guides for the environment (`not_found`), paused
delivery (`unavailable`), newer schema versions (`incompatible`), a different
active guide (`busy` + `activeFlowId`), unsafe dynamic first routes
(`wrong_route`) and preview tabs (`preview_mode`). Starting the same active
guide resumes/reports `alreadyRunning`; a completed or dismissed guide creates
a new run id and start event while preserving earlier analytics. The launcher
calls `start` with `source: "launcher"`; explicit runtime callers default to
`"manual"`; automatic route starts remain `"automatic"`. Automatic starts are
suppressed while the launcher panel is open so a route change cannot draw a
tour behind the help menu; closing it does not immediately replay on the same
route.

## Event ingestion and analytics

`startRuntime` queues every runtime event and sends batches to
`POST <apiOrigin>/api/sdk/events?key=…` (ADR 0011):

1. Events carry a client-generated `eventKey`, the client-generated `runId`,
   flow id/version, optional step id, anonymous visitor id, route, optional
   `source` (`automatic`, `manual`, `launcher`) and time. Launcher selections
   also emit `guide_selected` on the run; launcher opens have no flow or run
   and go to `POST /api/sdk/launcher-events` instead, stored in the separate
   `launcher_events` table so an open never inflates a funnel. Nothing else —
   no DOM, no form values, no page copy, no IP.
2. The endpoint applies the same environment-key and exact-origin rules as
   delivery. It rejects events for snapshots the environment never published,
   draft flows, and foreign projects.
3. `flow_runs` is upserted by `runId` (one row per visit; `status`,
   `startSource` defaulting to `automatic`, `currentStepId`, `lastSeenAt`,
   `completedAt`). `flow_events` appends with a unique `eventKey`, so retries
   and reloads are idempotent. Older SDKs that send no `source` remain valid
   and are treated as automatic.
4. The SDK flushes every 1.5 seconds, retries on network, 5xx and 429, keeps a
   bounded queue, and sends a `text/plain` beacon on `pagehide` so a page
   navigation does not need a preflight. A failed batch loses analytics, never
   the tour.
5. The project page groups events and runs for the flow's active version:
   started/completed/dismissed runs split by auto/manual/Help start source and
   per-step viewed/completed/skipped/missing. It is labelled with the version
   because snapshots are different journeys. Launcher opens are counted
   separately and idempotently by `eventKey`.

`end_users.lastSeenAt` is touched for each anonymous visitor. No external
identity is attached yet; `identify` is still a contract, not a call.

Analytics is best-effort by design. A forged origin can inflate counts, and a
blocked beacon loses them; neither is a security boundary.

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
(`pauseRun`, `resumeRun`, `completeRun`, `shouldAutoResume`, `canStartFlow`);
the persisted shape is `flowRunStateSchema` (`status`, `pausedReason`,
`completedStepIds`, `completedAt`, `expiresAt`, `lastRoute`).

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

Milestone 4 schema (`apps/web/prisma/schema.prisma`):

- `User` (id = Supabase `sub`) → `Membership` → `Organization`
- `Organization` → `Project` → `Environment`
- `Project` → `Flow` → `FlowStep` (draft) / `FlowVersion` (published snapshot)
- `Environment` → `EndUser` (anonymous id + optional external id + traits)
- `PickerSession` → one environment, one flow, one dashboard origin, 30-minute
  expiry, `consumedAt` for revocation; multiple steps while active
- `Flow` → `activeVersionId` → one `FlowVersion` (what delivery serves)
- `Environment` / `Project` / `Flow` → `FlowRun` (one row per visit, keyed by
  the client run id, with `startSource`) → `FlowEvent` (unique `eventKey`,
  step id, route, timestamp)
- `Environment` / `Project` → `LauncherEvent` (launcher-opened telemetry with
  no flow or run, unique `eventKey`)
- `Organization` → `trialEndsAt` (the automatic cardless 7-day trial started
  at workspace creation), `BillingCustomer` (one Dodo customer) and
  `Subscription` (one row: status, price, trial end, period end);
  `BillingEvent` stores the webhook id for idempotency (ADR 0015)

Each `Environment` has a public key and `allowedOrigins`. Public keys identify
an environment and are safe in the browser; they do not authorise writes.
Origins are editable per environment from the project page. Key rotation is not
built yet.

Still deferred: activation rules, per-run version pinning, theming, and a
retention policy for runs/events.

## Billing and plan limits

Dodo Payments is the merchant of record. The app creates a hosted checkout
session server-side and mirrors subscription state from signed webhooks
(`POST /api/billing/webhook`) and from the checkout return path. No card data
reaches this app, and the dashboard never asks for it. The plan — $29/month,
7-day card-optional trial, 5,000 monthly active users — lives in
`lib/pricing.ts` and is shared by the pricing page, checkout and
`npm run billing:setup` (ADR 0015). Creating the first workspace starts the
trial automatically with no card; adding a payment method later sends only the
remaining trial days to Dodo.

Delivery asks `lib/delivery-gate.ts` before serving anything, and that module
returns one of three answers: serve, paused for billing, paused for usage.

- **Billing.** Tours are served while the workspace's automatic cardless
  trial is still running, or while the mirrored subscription is `active` (a
  running trial counts) or `past_due` (Dodo is still retrying the charge). Once
  a subscription row exists it is authoritative, except that a `pending`
  checkout keeps an unexpired trial alive. Every other state — an ended trial
  without a card, `on_hold`, paused, cancelled, expired — answers with no flows
  and `paused: "billing"`. Visitors already in a tour keep the steps they
  downloaded. The check is cached for a minute and cleared whenever a verified
  write changes the subscription.
- **Usage.** `GET /api/sdk/flows` returns no flows once 5,000 distinct visitors
  have appeared in the workspace's event stream for the calendar month, and
  resumes on the 1st, with `paused: "usage"`. Nothing is charged as overage.
  Because the count reads `flow_events`, the limit inherits the properties of
  analytics: it is best-effort, spoofable and not a metered bill.

Billing configuration is optional at build time. Without
`DODO_PAYMENTS_API_KEY` and `DODO_PAYMENTS_PRODUCT_ID`, the pricing page still
renders, the billing page explains that billing is not configured, and delivery
is *not* paused — an environment where nothing can be bought must not take the
product offline (ADR 0015).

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
