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

- `POST /dashboard/projects/[id]` mints a 30-minute `PickerSession` scoped to
  one environment and one draft flow, then redirects to the demo with the
  capability in the URL fragment (ADR 0008).
- `packages/picker` injects the overlay only when a session is present: hover
  highlight, selector preview, click capture, ranked candidates, health label,
  Esc/Cancel/Close, and a "Back to project" link. A no-session page is
  byte-for-byte unchanged.
- `GET /api/picker/sessions/:id` returns the scope and `POST …/selection`
  validates the Zod contract, enforces origin and expiry, and appends the draft
  step in a transaction. One session can append several steps while active.
- The project page lists the draft tour with each step's selector, route and
  health, and links to a demo picker session.
- The demo remembers the capability in `sessionStorage` so a full-page
  navigation resumes the pick for the remaining session lifetime.
- `packages/runtime` exports `resolveTarget`, the ranked fallback walker the
  runtime will use.
- `npm run verify:picker` covers session scope, expiry, revocation,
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

## Milestone 3 — Runtime MVP 🟡 Slice shipped

Published flow delivery, spotlight steps, same-origin multi-route continuity,
and the pause/resume/completion guarantees.

**Delivered**

- Project page actions publish the oldest draft into a validated,
  append-only `flow_versions` snapshot and update the flow to `PUBLISHED`.
  Re-publishing creates the next version; earlier snapshots stay immutable,
  and draft edits never alter them. A loaded document keeps the definition it
  started with; a reload follows the active version (ADR 0010).
- Environment cards edit `allowed_origins` in place (add/remove chips). Origins
  are canonicalized to scheme/host/port.
- `GET /api/sdk/flows?key=…` resolves the environment public key, requires the
  request origin to be on that environment's allow-list, and serves the active
  valid snapshot of every published flow with `Vary: Origin` and no
  credentials (ADRs 0009 and 0010). `OPTIONS` answers preflight for allowed origins only.
- `startRuntime({ projectKey, apiOrigin })` in `packages/runtime` fetches flows,
  matches `location.pathname`, and renders a spotlit target plus tooltip with
  Back/Next/Finish. It depends on no framework and no React.
- Runs persist in `localStorage` per project and flow: a reload resumes the
  same step; a completed or dismissed flow never starts again.
- Browser back/forward and ordinary SPA navigation pause the run, keep its step
  and completed steps, and show an explicit Resume. Tour-initiated Next/Resume
  navigation stays active across a full page load.
- A selector that no longer resolves shows an in-page "couldn't find this
  element" card with Skip step / Close tour. `resolveTarget` walks the ranked
  candidates first.
- `npm run verify:delivery` checks authorization, CORS/HTTP, latest-version
  selection, draft immutability and the run-state guards against the real
  database.

**Acceptance criteria**

- ✅ A four-step, two-route flow runs end to end in `apps/demo` (`/` → step 1,
  step 2; step 3 on `/projects/new`; step 4 back on `/`).
- ✅ A full page reload mid-flow resumes at the correct step with the run still
  active.
- ✅ A missing target shows a readable fallback card instead of a broken
  overlay.
- ✅ Pausing on browser back preserves two completed steps; Resume returns to
  the paused step instead of replaying them.
- ✅ The runtime package has no React dependency (it imports only
  `@onboarding/schemas`). A KB budget has not been set or measured yet.
- ⏳ Completion conditions beyond the button (`target_click`, `event`,
  `route_reached`) and the event stream are not implemented; analytics is
  Milestone 4.

**Not in this milestone:** editing or reordering steps, step copy controls,
welcome-modal steps, version history/rollback, activation rules, event
ingestion, and key rotation.

## Milestone 4 — Publishing and analytics ✅ Verified

Version history, rollback, and honest per-step analytics (viewed, completed,
skipped, target missing).

**Delivered**

- `flows.active_version_id` is the single source of truth for what customers
  receive (ADR 0010). Publishing writes the snapshot and moves the pointer in
  one transaction; rollback moves the pointer back. The migration backfilled
  the pointer for flows published in Milestone 3.
- The project page lists the newest 20 versions with **Make live**, and the
  funnel is labelled with the version it describes so numbers from different
  journeys are never mixed.
- `POST /api/sdk/events?key=…` accepts a narrow, anonymous, idempotent event
  batch from the same origin allow-list as delivery (ADR 0011). The runtime
  queues, batches, retries, and sends a beacon on `pagehide`.
- Ingestion upserts `flow_runs` (one row per visit, keyed by the client's run
  id) and appends `flow_events` with a unique client-generated `event_key`.
  Replays are counted as duplicates, not stored twice.
- Events and runs are scoped to the environment and project; events for a
  draft flow, an unpublished version, or a foreign snapshot are rejected.
- `end_users.lastSeenAt` is touched for each anonymous visitor; no external
  identity is attached yet.
- The project page shows started/completed/dismissed runs, completion rate,
  and per-step viewed/completed/skipped/missing counts for the live version,
  scoped to one environment (development/staging/production tabs).
- `npm run verify:delivery` now also covers event authorization over HTTP,
  duplicate delivery, rejected snapshots, run upserts, funnel counts, and
  version-scoped rollback.

**Acceptance criteria**

- ✅ Publishing creates an immutable version; **Make live** repoints traffic
  without writing a new snapshot (browser: v2 published, v1 made live again).
- ✅ Editing a draft never alters a live run; a loaded document keeps the
  definition it started with, and a reload follows the active pointer.
- ✅ Funnel numbers match the event stream with no double counting. A completed
  four-step run reports one started run, one completed run, one view and one
  completion per step; replaying the batch adds duplicates, not counts.
- ✅ A snapshot the environment never published, and a draft flow with a stored
  version, are rejected by ingestion.
- ⏳ Activation rules (`target_click`, `event`, `route_reached`), segment
  targeting, and step-copy editing are not implemented.

**Not in this milestone:** the builder UI (editing/reordering/copy), welcome
modals, activation rules, session replay, A/B tests, key rotation, and
per-run version pinning.

## Milestone 5 — Builder 🟡 Slice shipped

The dashboard surface that turns picks into a designed flow: rename flows, edit
step copy, choose placement, reorder, delete, and publish.

**Delivered**

- `/dashboard/projects/[projectId]/flows/[flowId]` renames the flow and edits
  each step's title, body, placement (`auto/top/bottom/left/right/center`) and
  progress label. Every save is a draft edit; a banner says the live tour
  changes only on the next publish.
- Steps move up/down and delete behind a disclosure. Ordering swaps under the
  unique `(flow_id, position)` constraint; deleting closes the gap, so
  positions stay `0..n-1` (ADR 0012).
- The editor publishes with the same validated `publishFlow` action as the
  project page, and links to the demo, which runs the real SDK.
- The project page links each flow to the editor and keeps the read-only list
  with routes, selectors and health.
- Step edits are scoped through the flow to the project and the caller's
  membership in one query; a guessed step id cannot cross a workspace.
- `npm run verify:builder` covers the swap, edge no-ops, delete compaction,
  unique positions and cross-flow refusal against the real database.

**Acceptance criteria**

- ✅ A non-technical user can rename the flow and every step, change
  placement/progress, reorder steps, and delete one without touching the
  database (browser-verified: copy saved, step 2 moved up and back, a temporary
  step deleted and positions compacted).
- ✅ Publishing from the editor produces the same validated snapshot as the
  project page; the runtime then shows the new title and body (browser-proven
  with v3 of the demo tour).
- ✅ Draft edits never change a published version; the version list and live
  funnel are unchanged until a publish or **Make live**.
- ⏳ There is no embedded preview. "Open demo" plus a publish is the preview,
  and it runs the shipped SDK rather than a mock.
- ⏳ Welcome-modal steps, creating steps from scratch, and drag-and-drop are
  not implemented.

**Not in this milestone:** embedded preview, welcome-modal steps, step types
other than the picked spotlight, drag-and-drop, optimistic concurrency, key
rotation, and analytics beyond the live version.

## Milestone 6 — Activation rules ✅ Verified

A step no longer has to end on a Next button. The completion rule is authored
in the editor, validated on publish, and enforced by the shipped runtime.

**Delivered**

- Completion types: `button` (default), `target_click`, `event` and
  `route_reached`. The editor exposes a rule selector, an event name and a
  completion path per step; empty values are stored as null.
- The server action rejects an event without a name, a click step without a
  target element, and a route rule that does not start with `/` or that equals
  the step's own route.
- Publishing carries `completion.type`, `completion.eventName` and
  `completion.route` into the snapshot, and Zod rejects malformed rules before
  a version is written (ADR 0013).
- The runtime shows no Next button on a rule-based step, so a visitor cannot
  bypass the rule. It renders a hint instead: click the highlighted element,
  wait for the event, or reach the path.
- `target_click` completes on a capture-phase click on the tracked element;
  `event` completes when the host dispatches
  `window.dispatchEvent(new CustomEvent("onboarding:event", { detail: { name } }))`
  or calls `handle.track(name)`; `route_reached` completes on a client-side
  route change or a full page load that lands on the completion path, without
  the history pause that protects every other navigation.
- The demo dispatches `project_created` after a real project is created.
- `verify:builder` asserts the publish contract (each rule round-trips, invalid
  rules are rejected); `verify:delivery` asserts the served snapshot keeps the
  rules.

**Acceptance criteria**

- ✅ A step can complete on `target_click`, a named `event`, or `route_reached`,
  and the runtime enforces it. Browser-proven with a three-step tour: clicking
  the highlighted "New project" button, creating a real project (which fires
  `project_created`), and reaching `/settings/integrations` each completed the
  step; the live funnel for the version shows `1 started · 1 completed · 100%`
  with every step viewed and completed once.
- ✅ A rule-based step cannot be advanced with a Next button; the tooltip only
  offers Back and the rule hint.
- ✅ Completion rules survive publish and delivery, and are version-scoped, so
  editing a draft rule never changes an in-flight run.
- → An embedded preview and optimistic concurrency were left to Milestone 7 and
  are now shipped there.

**Not in this milestone:** embedded draft preview, optimistic concurrency,
welcome-modal authoring, step creation without the picker, drag-and-drop, key
rotation, and analytics beyond the live version.

## Milestone 7 — Preview and concurrency ✅ Verified

See a draft with the real runtime before publishing, and stop two editors from
overwriting each other.

**Delivered**

- `preview_sessions` (migration `20261215140000_m7_preview_sessions`) holds a
  15-minute, reusable, origin-bound capability to read one draft. The editor's
  **Preview draft** button mints one and opens the demo in a new tab with the
  token in the fragment.
- `GET /api/sdk/preview?token=…` serves the draft through the same
  `buildPublishedDefinition` that publishing uses, in a distinct
  `mode: "preview"` shape, with `no-store`, an exact-Origin check, `403` for
  another origin, `404` for missing/expired, and `422` for a draft that would
  not publish. It never writes a version and does not require the flow to be
  published (ADR 0014).
- The runtime accepts `preview: { token }` instead of a project key, keeps
  preview run state under a token-scoped key, and reports no analytics, so a
  rehearsal cannot enter a funnel. The demo shows a preview banner with an Exit
  action and keeps the token across route changes and reloads.
- Editor forms carry the `updatedAt` they rendered (and the current flow name).
  A stale form is refused with "This step changed in another tab" instead of
  overwriting. `updateStep` makes that a compare-and-swap in its write; reorder
  and delete check then act inside the existing transaction.
- `npm run verify:preview` covers tenant scope, origin refusal, expiry, reuse,
  draft-versus-published content, the publish-time validation error, and the
  HTTP contract; `verify:builder` asserts the stale predicate and both sides of
  the compare-and-swap against the real database.

**Acceptance criteria**

- ✅ A flow can be previewed in the dashboard against a real page without
  writing a published version. Browser-proven: after renaming a draft step to
  "Start with a project (draft)", **Preview draft** opened the demo, the
  tooltip rendered the draft title (the live v2 kept the old one), the preview
  banner was visible, and the run was stored under `onboarding:preview:run:`
  with no published version created.
- ✅ Two editors cannot silently overwrite each other. Browser-proven: a form
  saved, then the same form re-submitted with its previous `updatedAt`
  produced the stale error and left the first save in place. Automated checks
  show a stale compare-and-swap affects zero rows while a fresh one affects
  one.
- ⏳ Reorder and delete still have a read-then-write window (milliseconds), and
  preview sessions are not swept yet. Both are documented.

**Not in this milestone:** welcome-modal authoring, step creation without the
picker, drag-and-drop, key rotation, retention sweeps, and analytics beyond the
live version.

## Milestone 8 — Launch pricing and billing 🟡 Built, Dodo credentials pending

One plan ($29/month after a 14-day trial), a public pricing page, a billing
surface in the workspace, and the same configuration in Dodo Payments.

**Delivered**

- `apps/web/src/lib/pricing.ts` is the single definition of the plan: $29
  (2,900 minor units), USD, 14-day trial, 5,000 monthly active users, and the
  six included features. The marketing page, dashboard, checkout and setup
  script read it.
- `/pricing` — one plan card (no tiers), the MAU limit with its consequence,
  and a billing FAQ; linked from the landing nav, the section CTA and the
  footer. Landing copy no longer says Mavcue is free.
- Dashboard `Billing` under **Account** in the workspace rail: status
  (trial/active/on hold/past due/cancelled/expired), trial end or renewal date,
  this month's usage against the limit, and the included features. Owner and
  admin can start a trial or open Dodo's customer portal; a member sees why
  they cannot.
- `subscriptions`, `billing_customers`, `billing_events` (migration
  `20261216072613_m8_billing`). State arrives only from a verified
  Standard-Webhooks-signed `POST /api/billing/webhook` or a checkout-return
  sync matched to the workspace's Dodo customer.
- `GET /api/sdk/flows` serves tours only while the subscription is `active`
  (trial included) or `past_due`; every other state, and any month already at
  5,000 distinct visitors, answers with no flows plus `paused: "billing" |
  "usage"` (ADR 0015). The runtime names the reason in the console and the
  billing page says "Tours are paused" with the action that fixes it.
- `npm run billing:setup` creates or verifies the Dodo product, including the
  card-optional trial flag, and prints the environment lines.

**Acceptance criteria**

- ✅ The public page, dashboard and checkout read the same price and trial
  length; changing `lib/pricing.ts` changes all three.
- ✅ A correctly signed `subscription.active` webhook creates the trial row;
  a duplicate delivery is acknowledged without a second write; an unsigned or
  stale request is refused with `401`.
- ✅ The billing page renders the trial state, the usage count from the real
  event stream, and a disabled start button when Dodo is unconfigured.
- ✅ `verify:delivery` covers the gate: no subscription, `active`, `past_due`,
  `on_hold` and `cancelled` each produce the documented answer, and an
  unconfigured environment stays open.
- ✅ Browser-checked at 1440 and 390 with no horizontal overflow.
- ⏳ No Dodo API key exists in this environment, so the live checkout, portal
  and webhook delivery have not been exercised against Dodo's sandbox. The
  setup script and webhook contract are ready for that step.

**Not in this milestone:** plan changes or proration, annual billing, invoices
or receipts in the dashboard, and per-workspace trial-abuse prevention.

## Deliberately deferred

Chrome extension, AI generation, session replay, surveys, A/B tests,
cross-domain journeys, and enterprise permissions. Each has a documented reason
in `docs/risks.md`; none should be built to make a screen look complete.
