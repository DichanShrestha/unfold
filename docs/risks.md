# Technical risks and unresolved decisions

## Risks

### 1. SDK-only picker (highest risk)

**Risk.** Without a browser extension, the picker can only inspect the DOM of
pages that actually load the SDK. A customer who wants to target a page that
does not load the SDK cannot be served, and the handshake between the dashboard
and the customer's window has to be built and secured by us.

**Mitigation.** The picker runs from the same published runtime bundle that
customers already add to their app, launched by a 30-minute session id with an
allow-listed app origin; selections are validated and persisted by the
dashboard API, never by the customer page (ADR 0008). The transport was proven
on the demo app in the Milestone 2 slice: hover, selection, persistence, origin
refusal and expiry all behave as designed.

**Unresolved.** Whether customers will accept adding the SDK before they can
author their first flow. If that turns out to be a blocker, a bookmarklet is a
smaller fallback than a full extension — decide after the runtime MVP.

### 2. Selector reliability across deploys

**Risk.** Every selector is a promise about markup we do not control. Class
names change, IDs get generated, and copy changes.

**Mitigation.** Candidates are captured in priority order with uniqueness
recorded at capture time; `resolveTarget` walks them in ranked order and skips
selectors the browser rejects. Health labels (`stable`, `needs_review`,
`fragile`) are stored per step and shown in the draft tour. In the demo, an
element without a `data-tour` attribute captured as a class selector and was
correctly labelled `fragile` — the label is honest, not decorative. Customers
are encouraged to add `data-onboard`.

**Unresolved.** We do not yet have a way to detect that a live flow broke in
production. A scheduled selector check is the obvious follow-up; it is not in
scope for the runtime MVP.

### 3. Route continuity is genuinely hard

**Risk.** A same-origin navigation can be a soft route change, a full reload, a
redirect, or a client-side transition that fails. The runtime must survive all
four without showing a step on the wrong page or resuming twice.

**Mitigation.** Run state is persisted per project and flow in `localStorage`
(`stepId`, `completedStepIds`, `lastRoute`, `expiresAt`, `completedAt`) and only
resumes when the current route matches the step's route rule and the run has not
expired. Tour-initiated navigation marks the run active before `location.assign`
so the next document continues the same step. SPA route changes the tour did not
initiate, and browser back/forward, pause the run and show an explicit Resume;
completed runs are never selected again. The Milestone 3 slice was exercised on
the demo across `/` and `/projects/new`, including a mid-flow reload and a
history back.

**Unresolved.** The runtime polls `location.pathname` every 400ms rather than
subscribing to a router. That is framework-agnostic and adequate for the demo,
but a host app that changes routes without changing the path, or uses heavy
view transitions, may pause at an awkward moment. A documented adapter hook is
the likely follow-up. Runs are also not pinned to a version across reloads: a
reload after a publish or rollback follows the active pointer, and only falls
back by step id. Serving a run's original snapshot needs a per-run pin or a
versioned delivery request.

### 4. Cross-origin journeys

**Risk.** Real onboarding often crosses subdomains (`app.` → `docs.`) or
origins. Same-origin is simpler and safer but will not cover every customer.

**Mitigation.** Same-origin only in v1, with `allowedOrigins` already modelled
per environment so the data model does not need to change later.

**Unresolved.** Session continuity across origins (cookie scope, storage
partitioning, Safari ITP). Requires a separate design; not scheduled.

### 5. Runtime weight and CSS isolation

**Risk.** The runtime is injected into someone else's product. Any global CSS,
font, or React dependency becomes their bug.

**Mitigation.** Runtime and picker stay framework-independent, styles are
scoped, and `apps/demo` never imports `@onboarding/ui` — so leakage fails
visibly during development.

**Unresolved.** The actual KB budget has not been set. Agree on a number before
the runtime MVP ships.

### 6. Toolchain churn

**Risk.** This stack is young: Next.js 16 Cache Components and partial
prefetching, Prisma 7 (with Prisma CLI 8 already in release candidate), Tailwind
4, React 19, Base UI behind shadcn/ui.

**Mitigation.** Versions are pinned. Prisma stays on `7.10.1` until 8 is stable.
`cacheComponents: true` is kept because retrofitting it later is more expensive
than learning it now, and the docs in `node_modules/next/dist/docs` are treated
as the source of truth.

**Unresolved.** Node 20 is still supported but `@prisma/streams-local` (a
transitive install) already warns it wants Node 22. Plan a Node 22 upgrade
before it becomes blocking.

### 7. Connection pooling and migrations on Supabase

**Risk.** The linked project currently exposes both migrations and runtime
traffic through the same session pooler URL on port 5432. That is fine locally
and for a single Node server, but serverless deployments exhaust connections
unless app traffic uses the transaction pooler (port 6543 with `pgbouncer=true`).

**Mitigation.** `/api/health` reports live connectivity and the expected table
count; `DIRECT_URL` is supported and preferred for CLI migrations.

**Unresolved.** Split the URLs before deploying to a serverless host, and add
`prisma migrate deploy` to CI with a credentials secret. Neither is done yet.

### 8. Google is the only sign-in method

**Risk.** Anyone without a Google account cannot use the product at all. Google
also refuses OAuth inside embedded or automation browsers ("This browser or app
may not be secure"), which affects agent-driven testing rather than end users.

**Mitigation.** The provider is configured and a real sign-in has been observed
end to end. The Server Action still queries `/auth/v1/settings` first, so a
future provider misconfiguration produces a readable message instead of
Supabase's JSON error. For automation, `POST /api/dev/session` signs in one
pre-created fixture account (404 in production and unless `ALLOW_DEV_AUTH=true`);
see `docs/testing.md`.

**Open.** Re-evaluate if a customer's team is not on Google Workspace. Adding a
provider is a login-panel change, not a tenancy change.

**Known constraint.** Google rejects OAuth inside embedded or automation
browsers ("This browser or app may not be secure"). Finish sign-in in a regular
Chrome/Safari window; the in-app preview browser cannot complete it. If a Google
Workspace admin restricts third-party apps, the OAuth client must be allowed by
that admin too.

### 9. Authorization relies on every query being scoped

**Risk.** Supabase RLS is not used; Prisma queries run as the database owner.
One query written without a `memberships` filter would leak another tenant's
data.

**Mitigation.** All tenant queries live in `src/lib/tenancy.ts` and take a
`userId`; access is filtered in the same query that loads the row. Pages and
Server Actions re-check the session instead of trusting the proxy.
`npm run verify:isolation` asserts cross-tenant reads return `null`.

**Unresolved.** There is no lint rule yet that forbids importing `getDb()`
outside `lib/`. Adding one is cheap and worth doing in Milestone 2.

## Decisions already made (see `docs/decisions/`)

- npm workspaces, Prisma inside `apps/web` (ADR 0001)
- SDK-only picker, no extension (ADR 0002)
- Drafts relational, published versions immutable snapshots (ADR 0003)
- Prisma 7 with pooled/direct connection split (ADR 0004)
- Anonymous-first identity with optional identification (ADR 0005)
- Browser navigation pauses a run; it never replays (ADR 0006)
- Google OAuth is the only sign-in method (ADR 0007)
- Picker sessions are fragment capabilities, not postMessage (ADR 0008)

### 10. Picker capabilities are bearer tokens

**Risk.** The picker session id can append steps to one draft flow. If it leaks
it can be replayed from a page on the recorded app origin until it expires, or
used to read the project name and flow name.

**Mitigation.** The id is random (uuid v4), stripped from the address bar and
stored in `sessionStorage` so third-party assets and access logs never see it,
expires after 30 minutes, and can be revoked with `consumedAt`. Each save is
still origin-checked against the database row. The picker is disabled while a
published tour is running, and vice versa, so the two overlays cannot both act
on one click. CORS is limited to the recorded origin with no credentials, so a
leaked id is useless from any other site. The dashboard requires a real session
and membership before minting one.

**Unresolved.** If the app origin is compromised, the token is replayable
within its lifetime. Shortening the TTL or binding the session to a nonce
returned by the overlay would narrow that window; neither is needed yet.

### 11. Published flows are public content

**Risk.** Anyone who learns an environment public key can call the delivery API
with a forged `Origin` header and read every published step. The origin
allow-list is a CORS rule that browsers enforce; it is not authentication.

**Mitigation.** Published flow definitions are content the customer already
ships to every visitor's browser, so confidentiality was never the goal. Keys
only select an environment; they cannot write, publish, or read drafts. The
dashboard requires a real session and membership before anything is published
or an origin is changed. Responses are `Vary: Origin` with a short private
cache so a shared cache cannot cross origins.

**Unresolved.** If a customer ever puts sensitive copy in a tour (an internal
URL, a promo code), a signed delivery token or a proxy is required. Do not
describe the public key as secret in UI or docs.

### 12. Analytics is best-effort and spoofable

**Risk.** Events are sent from the browser with a public key and an `Origin`
that a non-browser client can forge. A blocked beacon, an aggressive ad
blocker, or a closed tab loses events. Funnel numbers can be inflated by anyone
who knows the key, and they are not a billing or compliance record.

**Mitigation.** Ingestion validates the environment, origin, flow, version and
batch size, and is idempotent per `eventKey`/`runId`, so honest retries never
double count. Runs are counted from `flow_runs` rather than a start event, so a
lost start does not hide a run. Step counts are one-shot per run and version
scoped. The UI says numbers can be incomplete instead of implying exactness.

**Unresolved.** There is no retention or rollup policy yet: `flow_events` grows
with every step view. Before volume matters, add a daily rollup (or a TTL) and a
dashboard that reads it. The plan's monthly active-user limit now counts
`flow_events` too, so a lost or spoofed event can under- or over-count usage by
at most one person — the limit is a fair-use control, never a bill. Making
either number trustworthy would need a server-side token or an ingestion proxy.

### 13. Event payloads must stay anonymous

**Risk.** A future `identify` call, a custom property, or a debugging field
could put an email, a form value, or page copy into `flow_events`, turning an
anonymous stream into a PII store.

**Mitigation.** The shared schema is a closed object with no free-form metadata
on the wire, and ingestion writes only known columns. `end_users` keeps the
anonymous id and an optional opaque external id; traits are opt-in and not
collected by the runtime. The runtime never reads DOM text into an event.

**Unresolved.** `FlowEvent.metadata` exists in the schema for a future
server-side enrichment but is not written by ingestion today. Keep it that way
until there is a documented purpose and a retention rule.

### 14. Editor concurrency is optimistic and preview links are capabilities

**Risk.** The editor is not a realtime surface. Two people can have the same
flow open, and the second save is refused rather than merged, so work has to be
redone. Reorder and delete check the rendered `updatedAt` and then act inside a
transaction, which leaves a millisecond-wide window where the row can change in
between. A preview link is also a bearer capability: anyone who receives it
before it expires can open the draft from the demo origin.

**Mitigation.** Every mutating form carries the `updatedAt` it rendered (or the
current flow name), a mismatch redirects with "This step changed in another
tab", and `updateStep` puts the stamp in its `updateMany` (`where`) so the check
and the write are one compare-and-swap. Reorder and delete only affect draft
order, are protected by the unique `(flow_id, position)` constraint, and are
reversible. Preview tokens are random UUIDs in a URL fragment, valid for 15
minutes, bound to the recorded demo origin, `no-store`, read-only, and excluded
from analytics.

**Unresolved.** There is no merge, no lock, and no live presence; a long-open
tab must reload after a collaborator saves. `preview_sessions` has no sweep yet,
so expired rows accumulate (`expires_at` is indexed for one). A preview link
shared inside its window works from the demo origin, so previews should not be
posted publicly.

### 15. Completion rules can be authored but not verified

**Risk.** A `route_reached` step waits for a path that may not exist, and an
`event` step waits for a name the host app may never dispatch (a typo like
`project_created` vs `project.created`). The publish contract checks shape, not
reality, so a valid-looking rule can leave a visitor stuck on a step with no
Next button. The runtime also evaluates a step once: a target that appears
later than the flow lookup renders the missing-target card until the visitor
skips or closes.

**Mitigation.** The editor shows the rule in the step footer, the tooltip says
what it is waiting for, and Back and Close remain available so nobody is
trapped. Route rules must start with `/` and cannot equal the step's own route,
which catches the most common mistake. The demo proves all three rules against
real pages, and the funnel's `viewed`-without-`completed` rows make a stuck step
visible.

**Unresolved.** The preview (Milestone 7) renders the draft, so the author can
walk the tour before publishing, but it still cannot prove that the host app
dispatches the event name or that the route exists — it only shows what
happens. A MutationObserver-based retry for late targets is a separate fix;
until then, prefer stable targets that exist on first render.

### 16. Billing mirrors a system this app does not control

**Risk.** Dodo Payments owns the subscription, the card and the invoices. The
dashboard reads a local mirror that is only as current as the last webhook.
A webhook can be delayed, delivered out of order, or lost; a checkout return
can arrive before the webhook; and a misconfigured endpoint fails silently
from the buyer's point of view. A wrong mirror shows the wrong status, not the
wrong charge — but it can still prompt the wrong action ("Start a trial" for a
workspace that is already paying, or "cancel" for one that will renew
tomorrow).

**Mitigation.** Checkout is refused when the workspace already has an
open-status subscription, so a duplicate subscription cannot be started from
this UI. The mirror is written only by a signature-verified webhook (five-minute
timestamp tolerance) or by the return-path sync, which re-checks that the
subscription's Dodo customer belongs to the signed-in workspace. Webhook ids
are unique rows, recorded after the state change, so retries are safe and
duplicates do not double-write. Delivery itself refuses to serve tours unless
the mirror says `active` (or `past_due`, while Dodo retries), so a wrong mirror
that says "paying" can only be wrong in the generous direction — a stale
`active` row serves tours for one cache window, it does not bill anyone twice.
Missing configuration disables the start button and says so.

**Unresolved.** The live checkout, portal and webhook have not been exercised
against Dodo: no API key or product exists in this environment. Ordering is
handled by trusting the latest payload, not by comparing event timestamps — a
very old retry could in principle overwrite a newer state, which now matters
more: a stale `cancelled` event would pause a paying workspace's tours until the
next webhook corrects it. There is no reconciliation job that re-reads
subscriptions from the API, so a webhook that never arrives leaves delivery
paused (or, if the last write said `active`, serving) until someone intervenes.
Because the gate fails open when Dodo is unconfigured, a production deploy that
loses its Dodo variables gives the product away silently.
