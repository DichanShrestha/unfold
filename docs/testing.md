# Testing the authenticated app locally

## Why this exists

Google refuses OAuth inside embedded and automation browsers ("This browser or
app may not be secure"), so the agent's in-app browser cannot complete sign-in.
Rather than fake auth or weaken the product's Google-only rule (ADR 0007), there
is one local-only seam: a route that signs in a single pre-created account and
sets real Supabase cookies.

## Setup (once)

1. **Supabase → Authentication → Users → Add user.** Use a dedicated address such
   as `dev@example.com`, set a password, and tick **Auto Confirm User**.
2. Add to `apps/web/.env`:

   ```bash
   ALLOW_DEV_AUTH="true"
   DEV_AUTH_EMAIL="dev@example.com"
   DEV_AUTH_PASSWORD="…"
   ```

3. Restart `npm run dev`.

## Use

```bash
curl -i -X POST http://localhost:3000/api/dev/session
# 200 {"ok":true,"userId":"…","email":"dev@example.com"}
```

The response sets the same `sb-<ref>-auth-token` cookies a Google sign-in would,
so `http://localhost:3000/dashboard` is now authenticated in that browser
profile. From the agent's side this is what makes `/onboarding`,
`/dashboard` and project pages drivable in the in-app browser.

## Safety

The route returns `404` unless **all** of these hold:

- `NODE_ENV !== "production"`
- `ALLOW_DEV_AUTH === "true"`
- `DEV_AUTH_EMAIL` and `DEV_AUTH_PASSWORD` are set

It accepts no input, so it can only ever sign in that one account, and it adds
no UI. The product itself still offers Google and only Google. Keep these
variables out of deployed environments; `.env*` is git-ignored.

## Picker checks (Milestone 2)

### Automated

```bash
npm run verify:picker
```

Seeds one account, project and draft flow, then asserts against the real
database: session scope (project, development environment, `First tour`), the
fragment handoff, flow reuse, expiry, revocation, refusal for a non-member, and
the ranked selector fallback (`resolveTarget`). It deletes its rows afterwards.

`npm run verify:isolation` still covers the tenant boundary underneath it.

### In a real browser

Run both apps, allow `http://localhost:3001` as an origin on the project's
Install surface, then use **Open picker**. Picker and preview open the
environment's first allowed origin — never a hard-coded localhost fallback:


```bash
npm run dev        # dashboard on :3000
npm run dev:demo   # Acme Studio on :3001
```

- Hover: the element is highlighted and the preview shows the best selector
  (`[data-tour="create-project"]` on the demo dashboard).
- Click: the element is selected in the bottom panel with its selector, element
  summary and route. `↑ Parent` / `↓ Child` (or ArrowUp/ArrowDown) walk the DOM
  chain; Alt+click selects the parent section directly. `Re-pick` returns to
  hover mode without saving.
- **Save step**: the panel shows `Target saved · <selector> · step N` with
  **Pick another**, **Back to tours ↗** and **Close**. Pick another resets to
  hover without reopening the overlay; the session stays active.
- **Interact**: the overlay stops capturing clicks, so menus/modals open and
  links navigate normally. Switch back to **Pick** to capture elements in the
  new app state; **Pick another** resumes picking after a save.
- Route box + **Go**, **Reload** and **Back** move the app around. A full reload
  or route change keeps the picker armed because the capability stays in
  `sessionStorage` until **Close**.
- **Close** (or Esc in Pick mode) clears the session handoff, so a later reload
  injects nothing. An invalid, revoked or expired session shows "This picker
  session is invalid or has expired." instead of failing silently.
- Opening `http://localhost:3001/` without a session injects nothing.

For API behaviour, a valid origin gets `200`/`201`, another origin gets `403`
without `Access-Control-Allow-Origin`, an invalid body gets `422`, and an
invalid/revoked session gets a readable `404`. A single session accepts several
`POST …/selection` calls and appends each step with the next position. These
were verified by hand with `curl`; `verify:picker` covers the same rules at the
data layer.

## Runtime checks (Milestone 3)

### Automated

```bash
npm run verify:delivery
```

Seeds a project with two environments and publishes real snapshots, then
asserts: public-key lookup, exact-origin authorization (allowed, other, missing
`Origin`), CORS headers, active-version selection, draft edits not mutating a
published snapshot, draft flows excluded, malformed snapshots skipped, and the
run-state guards (pause keeps the step and completed ids, completion blocks
every restart, two-route matching).

It also covers Milestone 4 directly:

- Repointing `active_version_id` rolls delivery back to v1 and rolling forward
  switches it again, without writing a snapshot.
- A fresh event batch is accepted once; replaying the same batch reports
  duplicates and does not create a second run or double count a step.
- The run row has the last status, current step, version and `completed_at`,
  and the anonymous visitor is recorded.
- Events for an unpublished version, a draft flow, or a foreign flow are
  rejected.
- The funnel counts one started and one completed run, per-step views and
  skips, and is scoped to the active version (rollback shows the older
  snapshot's numbers).
- Against a running dashboard: delivery `200`/`403`/`404` with CORS, preflight,
  `Vary: Origin`, and event ingestion (`202` accepted, duplicate replay, `403`
  for another origin, `204` preflight, `no-store`). It deletes its rows
  afterwards.

The demo needs its runtime configuration in `apps/demo/.env.local`:

```bash
NEXT_PUBLIC_ONBOARDING_KEY="<development public key>"
NEXT_PUBLIC_ONBOARDING_API_ORIGIN="http://localhost:3000"
```

### In a real browser

Publish a flow and allow `http://localhost:3001` from the project page, then
open the demo:

- Step 1 appears spotlit; Next walks the steps on `/`.
- Next on a step whose route is `/projects/new` navigates there and step 3
  renders on the new page, still active.
- Reload mid-flow: the same step reappears from `localStorage`.
- Browser back: the tour pauses with a "Tour paused" pill, the persisted state
  keeps `completedStepIds`, and **Resume** returns to the paused step. It never
  replays finished steps.
- Finish: the run becomes `completed` with `completedAt`; reloading the demo
  shows no tour.
- A step whose selector no longer resolves shows the "couldn't find this
  element" card with Skip step / Close tour instead of a broken overlay.
- A page with no published flow, or the demo opened before a flow is published,
  injects nothing.

These were verified end to end against `apps/demo` on :3001. The runtime is not
covered by a DOM test suite yet; the state machine, delivery rules, ingestion
and funnel math are covered by `verify:delivery`.

### Analytics and rollback in a real browser

With the demo tour completed and the dashboard project open:

- The project card shows `2 started · 1 completed · 50%` for v1 and a row per
  step with viewed/completed/skipped/missing. The environment tabs
  (development / staging / production) scope the card; staging shows zero when
  the traffic happened on the development key.
- **Publish new version** creates v2 and labels the funnel `v2` with zero
  events, because numbers are version-scoped.
- **Make live** on v1 moves the badge back to `live v1`, restores the v1
  funnel, and the next delivery request serves v1 again.
- `localStorage` run state and the database `flow_runs` row agree on the
  completed step count after a full run.

A run whose stored step no longer exists in the active snapshot resumes at the
first uncompleted step rather than restarting; this is the fallback when a flow
is republished mid-run. True per-run version pinning is still deferred.

## In-app Help launcher and manual start

### Automated

```bash
npm run sdk:build                # verify:launcher imports the built SDK bundle
npm run dev                      # Mavcue dashboard on :3000
npm run verify:launcher
# If Mavcue is on another port (for example because a customer app uses :3000):
VERIFY_BASE_URL=http://localhost:3100 npm run verify:launcher
```

`verify:launcher` first exercises the catalog read model and HTTP contract
against the real database and a running dashboard (`VERIFY_BASE_URL` defaults
to `http://localhost:3000`): published-only summaries with no step bodies or
selectors, deduplicated multi-route guides, route suggestions that keep
unrelated guides, environment/project isolation, billing/usage gating,
publish/unpublish freshness, CORS/origin/no-store rules and launcher-open
deduplication. It then runs the bundled `@mavcue/sdk` inside `happy-dom`
against mocked APIs to cover automatic start unchanged, manual `start(flowId)`
results (`not_found`, `busy`, `unavailable`, `preview_mode`), replay after
completion and dismissal, no auto-start while the panel is open, launcher
enabled/disabled/config and keyboard/focus/SPA suggestion updates, plus
analytics attribution (`automatic`, `manual`, `launcher`, `guide_selected` and
separate launcher-open events). It seeds and removes its own accounts/flows.

### In an external Next.js app

The existing external Next.js customer app (Pageory) was checked against a
local Mavcue instance using its development key and allowed origin
`http://localhost:3000`:

- A first visit auto-started the 5-step published Pageory guide and completed
  all steps across `/dashboard`, `/editor`, `/dashboard/bookings` and
  `/dashboard/knowledge` without missing-target flashes.
- The floating Help button listed all published guides with description, step
  count and estimated duration. Route suggestions changed on SPA navigation.
- Selecting a guide while the auto tour was active was refused with the
  "finish the guide already open" message; the active tour was not interrupted.
- Selecting a cross-route guide from the launcher closed the panel and started
  the real runtime on `/editor`; finishing and choosing it again created a
  fresh replay run with a new `runId`.
- `flow_runs.startSource` recorded `automatic` and `launcher`; events included
  `guide_selected`, `flow_started`, step events and `flow_completed`;
  `launcher_events` recorded the opens separately.
- Reloading after completion auto-started nothing; existing onboarding stayed
  intact.

The integration run temporarily pointed the app's `MavcueTour` component at
local Mavcue and restored its production origin/key afterwards. The built
`@mavcue/sdk` 0.3.1 `dist` was copied into that app's local `node_modules` for
the test; nothing was published to npm or deployed.

## Builder checks (Milestone 5)

### Automated

```bash
npm run verify:builder
```

Seeds a flow with three steps, then asserts against the real database: moving a
step up swaps it under the unique `(flow_id, position)` constraint, the first
step cannot move up, the last cannot move down, moving through another flow id
is refused, deleting the middle step compacts positions to `0..n-1`, no
duplicate positions remain, and deleting twice reports no change. It deletes
its rows afterwards.

### In a real browser

Open a project → **Edit steps**:

- Rename the flow; the heading changes and the project page picks it up.
- Edit a step's title and body, save, publish a new version, and open the demo:
  the tooltip shows the new copy.
- Move a step up and back down; the order changes and the toast confirms.
- Add a temporary step through the database, then delete it in the editor: the
  disclosure reveals the action, the step disappears, and positions compact.
- Confirm the version list and live funnel do not change until a publish.

These were verified against the demo flow: step 1 saved "Create your first
project" plus body, v3 was published and the runtime rendered both, the second
step was moved up and back, and a temporary step was deleted with positions
left at 0, 1, 2, 3.

## Completion rules (Milestone 6)

### Automated

```bash
npm run verify:builder
npm run verify:delivery
```

`verify:builder` publishes in-memory drafts through `buildPublishedDefinition`
and asserts that a `target_click` step round-trips, an event step keeps its
name, a route step keeps its path, presentation settings survive publishing,
and that an event without a name, a route without a path, a route equal to the
step's own route, and a click step without a target are all rejected with a
readable error.

`verify:delivery` seeds a flow whose first step is `target_click` and second is
`event: project_created`, then asserts the published snapshot and the snapshot
served by `GET /api/sdk/flows` still carry those rules. Delivery authorization
and the rest of the Milestone 3/4 checks run unchanged.

### In a real browser

The demo workspace has an `Activation demo` flow with three steps:

1. `/` → highlight `[data-tour="create-project"]`, completes on `target_click`.
2. `/projects/new` → highlight the form, completes on `project_created`.
3. `/` → highlight the Integrations link, completes on
   `/settings/integrations`.

Clear `onboarding:*` keys in the demo, reload, then:

- Step 1 shows the hint "Click the highlighted element to continue." and no Next
  button. Clicking the highlighted "New project" button completes step 1 and
  the tour continues on `/projects/new`.
- Step 2 shows "Waiting for the app event \"project_created\"…". Filling the
  form and submitting dispatches the event from `ProjectProvider`; the runtime
  completes the step and sends the visitor back to `/`.
- Step 3 shows "Continue to /settings/integrations to finish this step."
  Clicking the highlighted Integrations link navigates; the run is marked
  `completed` instead of pausing on the route change.
- The project page's live funnel for the published version shows
  `1 started · 1 completed · 100%` and viewed/completed `1` on all three steps.

Observed end-to-end on v2 of the activation flow: localStorage held the same
run id with `status: "completed"` and three completed step ids, the tooltip was
gone on `/settings/integrations`, and no flow restarted after completion.

`First tour` was archived while proving this so only one flow is eligible on
`/`; archived flows keep their versions and funnel.

## Draft preview and stale saves (Milestone 7)

### Automated

```bash
npm run verify:preview
npm run verify:builder
```

`verify:preview` seeds two accounts and exercises the capability directly and
over HTTP: a member gets a fragment URL, a non-member cannot mint one, the
recorded origin resolves the draft (with the next version number), the session
is reusable, another origin gets `403` (including a request with no `Origin`),
an unknown or expired token gets `404`, the preview shows the *draft* copy
rather than the stale published snapshot, a draft that would not publish gets
`422` with the publish error, and a `DRAFT` flow previews fine. The HTTP checks
assert `no-store`, a CORS grant only for the recorded origin, and that no
version row is created.

`verify:builder` ends with the concurrency guard: a stamp read from the row is
not stale, a malformed stamp is stale, a stamp from an earlier render is stale,
a stale compare-and-swap affects zero rows, and a fresh one affects exactly one
and keeps its value.

### In a real browser

1. In the editor, change a step title to something obviously draft-only (for
   example append " (draft)").
2. Click **Preview draft**. A new demo tab opens, the tooltip shows the draft
   title while the live version keeps the published one, and the amber
   `PREVIEW · draft, not the published tour. Analytics are off.` banner is
   visible. localStorage gains `onboarding:preview:run:<token>:<flowId>`, the
   live run key is untouched, and the project page's funnel does not move.
3. Navigate and reload inside the preview tab: the token survives in
   `sessionStorage` and the preview restarts from the draft's first step. Exit
   clears it and returns the tab to the published tour.
4. Save a step in one tab, then submit an edit from a tab still holding the
   previous `updatedAt` (or delete/move a step in between). The stale batch is
   refused with "One or more steps changed in another tab. Reload and edit them
   again." and no part of it is written.

Observed on the activation flow: the preview rendered "Start with a project
(draft)" at v3 with no published version created, and a stale re-submit left
the fresh title untouched.

## Batch step editing and runtime UI

### Automated

```bash
npm run verify:builder
npm run typecheck
npm run lint
```

`verify:builder` includes a presentation round-trip check: a draft step with
`{ backdrop: "strong", showArrow: false, showProgress: false, dismissible:
false }` publishes with those exact values. The existing completion,
ordering, deletion and CAS checks run unchanged.

### In a real browser

Sandbox editor (`/dashboard/projects/<project>/flows/<flowId>`):

- Edit title, body and **Show progress** across multiple steps without saving;
  each edited step highlights, gets an **Unsaved** chip, and the sticky dock
  counts "N unsaved steps". Move/delete buttons are disabled while dirty.
  **Discard** returns to the last saved values.
- **Save all changes** shows a spinner, then the toast "All steps saved.
  Publish a new version to update the live tour.", and the inputs keep the new
  values after the redirect (no state reset). Reloading the page persists them.
  **Show progress** survives as `presentation.showProgress` on the draft row.
- The editor shows the amber "Unpublished changes — the draft differs from
  live vN" notice and the Tours page shows the amber `unpublished changes`
  chip with the new step title/body. Publishing clears both and the new copy
  appears in delivery.
- Moving a step with `useTransition` swaps order and toasts "Step order
  saved."; deleting a step opens the `<details>` confirmation, compacts
  positions and toasts "Step deleted. Publish a new version to update the
  live tour."

Demo runtime (`http://localhost:3001`, allowed origin on the project):

- The first step renders the branded card: flow-name eyebrow, `Step N of M`
  badge, progress bar, focused title/body, spotlight pulse, soft backdrop and
  arrow pointing at the target. `#mavcue-runtime-styles` exists once.
- A `showProgress: false` step hides the badge and bar. `backdrop: "none"` /
  `"strong"` change the dimming; `showArrow: false` hides the arrow;
  placement `top`/`bottom`/`left`/`right` places the arrow on the facing side;
  `auto` picks below/above/side when a tall target leaves no vertical room
  (verified on `/projects/new`, where the card sits above the form instead of
  covering it).
- Rule-based steps show the callout ("Waiting for the app event…", "Click the
  highlighted element to continue.") and no Next button. Escape or `×` closes
  a dismissible step; preview cards carry a `Preview` badge; a paused run shows
  the bottom-left Resume pill. Destroying the runtime removes the stylesheet
  and all `mvc-*` nodes.

## Billing (Milestone 8)

### Without Dodo credentials

Creating a workspace immediately starts its cardless 7-day trial
(`organizations.trial_ends_at`), so a fresh account serves tours right away
and `/dashboard/billing` reads "Trial · N days left" with **Add payment
method** disabled when billing is not configured. The page still renders the
plan and current month's active users (from `flow_events`), and delivery is
deliberately allowed in that unconfigured state because nothing can be bought.

### Delivery gate (automated)

`npm run verify:delivery` covers the entitlement rules end to end against the
real database, with dummy Dodo keys so the result does not depend on your
`.env`: no subscription → paused for billing; `active` (a running trial) →
served; `past_due` → served while Dodo retries; `on_hold` → paused;
`cancelled` → paused; keys removed → served again. In a browser, a paused
workspace logs `delivery is paused: …` in the SDK console and the billing page
shows the amber "Tours are paused" notice.

### Webhook contract (local)

The route verifies Standard Webhooks signatures, so a payload can be exercised
without a Dodo account. Add a throwaway secret to `apps/web/.env`:

```bash
DODO_PAYMENTS_WEBHOOK_KEY="whsec_$(printf 'local-test-secret' | base64)"
```

Link a fixture Dodo customer to a workspace, then sign
`{webhook-id}.{webhook-timestamp}.{body}` with the base64-decoded secret and
POST it to `http://localhost:3000/api/billing/webhook` with `webhook-id`,
`webhook-timestamp` and `webhook-signature: v1,<base64>`.

Expected: the first delivery returns `{"received":true}` and writes a
`subscriptions` row plus one `billing_events` row; replaying the same
`webhook-id` returns `{"received":true,"duplicate":true}` and writes nothing;
a wrong signature or a timestamp older than five minutes returns `401`; a
customer that no workspace owns is acknowledged with `ignored` and no
subscription is written.

`subscription.*` payloads map to the page as follows: `active` with a future
trial end reads "Trial · N days left", `on_hold` reads "On hold" with the
add-payment-method action, `cancelled` reads "Cancelled" and offers a new
start. The completion of a real checkout also lands on
`/dashboard/billing?checkout=return&subscription_id=…`, which fetches and
mirrors that subscription after re-checking its Dodo customer.

### Live sandbox

Needs `DODO_PAYMENTS_API_KEY` and `DODO_PAYMENTS_PRODUCT_ID`. Run
`npm run billing:setup` (test mode), add the printed variables, restart the dev
server, then use a Dodo test card on the hosted checkout and confirm the trial
appears in the dashboard. Forward webhooks locally with `dodo wh listen`.

## Later

Replace the dev seam with a proper Playwright login (service-role-created
session or storage-state) when there is an E2E suite. Add a Playwright spec for
the runtime once there is one; today the browser walkthrough is manual.
