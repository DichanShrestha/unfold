# 0009 — Published-flow delivery authorization

**Status:** Accepted; amended by ADR 0010. Delivery now serves the flow's
active snapshot (`flows.active_version_id`) instead of always the newest row,
so a rollback takes effect without a new publish. The authorization, origin
and CORS rules below are unchanged.

## Context

The runtime SDK executes inside a customer's app with no dashboard session and
no cookie. It still needs to discover the flows that belong to a project. Two
questions had to be answered before writing the endpoint:

1. What identifies the project, and is that identifier a secret?
2. What stops an unrelated site from loading the flow definitions?

## Decision

**The environment public key identifies the project.** Keys are already stored
in `environments.public_key`, are unique, and are displayed in the dashboard as
safe to ship in a browser. They are not credentials: they only select an
environment's published flows. A key can be rotated later without touching the
dashboard's auth model (rotation is not built yet).

**The request `Origin` must exactly match an entry in
`environments.allowed_origins`.** Origins are normalized to scheme/host/port
when an editor saves them. A request with no `Origin`, or with an origin that is
not listed, receives `403` with no `Access-Control-Allow-Origin`. Preflight is
answered only for an allowed origin. CORS is not treated as confidentiality:
published flow definitions are content the customer ships to browsers, and a
non-browser client can forge an `Origin`. The allow-list exists to keep a
customer's tours from executing on somebody else's site, not to hide the
definitions.

**Only immutable `flow_versions` rows are served.** Publishing validates the
draft with `publishedFlowDefinitionSchema` and stores a new version; the
delivery endpoint picks the latest valid snapshot of every `PUBLISHED` flow. A
malformed snapshot is skipped instead of failing the whole environment, and
draft edits never reach a running tour until the next publish.

**No cookies and no credentials.** The response sets
`Access-Control-Allow-Origin` for the allowed origin only, sends
`Vary: Origin`, and uses `Cache-Control: private, max-age=30` so a shared cache
cannot hand one origin's response to another.

## Consequences

- The runtime needs only `projectKey` + `apiOrigin`; no shared secret ships in
  the customer's bundle.
- Adding a customer's staging or production origin is an explicit dashboard
  action, and removing it takes effect on the next request.
- Delivery is public by design. If flows ever contain private content, a
  signed-token scheme or a server-side proxy is required — that is out of scope
  for this milestone.
- Rotating a key is still a future operation; today an old key keeps working
  until the environment is recreated.
