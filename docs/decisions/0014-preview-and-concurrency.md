# 0014 — Draft preview is a capability, and editor writes are conditional

**Status:** Accepted

## Context

Two gaps were left open after the builder shipped. Authors could only see a
step after publishing it, so copy and completion rules were tuned by
publishing noise. And two people editing one flow silently overwrote each
other: every action was last-write-wins, and a stale form would happily restore
an old title on top of a colleague's save.

Neither problem needs a new authoring concept. The draft already contains
everything the runtime renders; what was missing was a way to serve it to a
browser without publishing, and a way to notice that a form is out of date.

## Decision

### Preview is a capability, not a publication

`preview_sessions` is a row describing "this browser origin may fetch this
draft until `expires_at`". It stores the flow, the project, the author, the
demo origin, and a 15-minute TTL. The session id is a random UUID and is the
only credential.

- The editor mints a session and opens
  `<demo origin>/#onboarding_preview=<id>`. The token lives in the fragment, so
  it is not sent to the demo server, not logged there, and not leaked in a
  `Referer`.
- The runtime sends it to `GET /api/sdk/preview?token=…`. The endpoint
  authorizes on the exact recorded `Origin` and answers `403` for anything
  else, `404` for an unknown or expired token, and `no-store` always.
- A preview session is **reusable** for its lifetime: previewing means
  reloading, navigating and clicking through, so a token that died on first use
  would break the flow. Picker sessions are similarly reusable until expiry or
  explicit revocation, so a whole tour can be picked in one sitting.
- The response is deliberately a different shape from delivery
  (`mode: "preview"`, one `flow`, `nextVersion`) so a preview can never be
  mistaken for a published response.
- The document is built by `buildPublishedDefinition`, the same function
  publishing uses. A draft that would fail to publish gets `422` with the
  publish error, so the preview cannot show something a publish would reject.
- Nothing is written to `flow_versions`, and the flow does not have to be
  published.

### A preview is not traffic

- The runtime accepts `preview: { token }` instead of a project key, stores run
  state under `onboarding:preview:run:<token>:<flowId>`, and **never queues an
  analytics event**. The queue's flush is guarded as well, so a preview cannot
  reach the event endpoint even if an emitter sneaks through.
- A token-scoped key means each preview starts at step 1 instead of resuming a
  previous preview or the live run.
- The demo's runtime bridge keeps the token in `sessionStorage`, strips it from
  the URL, and shows a persistent "PREVIEW · draft, not the published tour"
  banner with an Exit button that clears it and reloads.

### Editor writes are conditional

- Every mutating form renders the row's `updatedAt` (steps) or current name
  (flow) as an `expected*` field.
- `stepIsStale` refuses a form whose stamp does not match the row, and the
  action redirects with "This step changed in another tab. Reload and edit it
  again." A malformed stamp counts as stale; a missing one is treated as "no
  expectation" so a forged POST still goes through authorization and
  validation.
- `updateStep` also puts the stamp in the `updateMany` `where` clause, so the
  check and the write are a single compare-and-swap. Two simultaneous saves
  cannot both win.
- `moveStep` and `deleteStep` read, check, then act inside the existing
  transaction. That narrows the window without closing it. It is acceptable
  because both only reorder a draft, positions are protected by the unique
  `(flow_id, position)` constraint, and the result is visible and reversible.
  No content is lost.
- Renaming is guarded by the **previous name**, not `updatedAt`, because
  publishing also touches the flow row (`active_version_id`). Using
  `updatedAt` would make an ordinary rename fail after any publish.

## Consequences

- Authors see the real runtime against the real app before publishing, so a
  typo in a route or an event name is caught in rehearsal rather than in a
  visitor's funnel.
- Funnels stay clean: a preview cannot start, complete, or pause a real run,
  and its events never leave the browser.
- Two editors now get an explicit refusal instead of silent loss. The cost is
  that a long-open editor tab must reload after someone else saves; the editor
  is deliberately not a realtime surface.
- The window between read and write remains for reorder and delete. It is
  documented in `docs/risks.md` rather than hidden.
- `preview_sessions` rows accumulate. `expires_at` is indexed so a sweep can be
  added with the retention work; until then the table grows slowly and is only
  read by token.
- A preview link is shareable within its 15-minute life. It only works from the
  recorded demo origin, so sharing it outside the team is not useful, but it is
  not a secret-bearing artefact that should be posted publicly.
