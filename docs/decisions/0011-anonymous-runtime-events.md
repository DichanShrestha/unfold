# 0011 — Anonymous, idempotent runtime events

**Status:** Accepted

## Context

The runtime can draw a tour, but the product needs to answer: how many people
started, which step lost them, and did the target element disappear? That
requires the runtime to report what happened without turning the SDK into a
tracking library.

The delivery endpoint already identifies an environment by public key and
authorizes a browser origin. The same rules can cover writes if the payload is
narrow and repeat-safe.

## Decision

**The client generates the identifiers.** A run id (uuid), a visitor id, and an
event key are created in the browser. `eventKey` is unique in the database, so
a retried batch after a reload or a flaky network cannot create a second row.
`runId` is the primary key of `flow_runs`, so a run is upserted, never
duplicated.

**Events are a fixed, anonymous vocabulary.** `flow_started`, `flow_paused`,
`flow_resumed`, `flow_completed`, `flow_dismissed`, `step_viewed`,
`step_completed`, `step_skipped`, `step_dismissed`, `target_missing`. Payloads
carry the run id, flow id and version, optional step id, the anonymous visitor
id, the route, and a timestamp. They never carry DOM snapshots, form values,
page copy, IP addresses, or an external identity.

**Ingestion is authorized like delivery.** `POST /api/sdk/events?key=…`
requires the same environment public key and an exact allowed `Origin`. A
batch is at most 50 events and 64 KB. The response reports `accepted`,
`duplicates`, and `rejected`, and is `no-store`.

**Only snapshots that belong to the environment and are published are
accepted.** An event for an unknown flow or version, a draft flow, or another
project is rejected rather than stored. A run whose id is already used by
another environment or flow is dropped whole.

**The funnel is computed from rows, not from a running counter.** `flow_runs`
holds one row per visit; `flow_events` holds the per-step stream. Runs started
and completed come from `flow_runs` grouped by status, so a lost start event
does not hide a run. Step views and completions are grouped from
`flow_events`, scoped to the flow's active version.

**Delivery is best-effort.** The runtime queues events, flushes every 1.5 s,
retries on network/5xx/429, and sends a `text/plain` beacon on `pagehide` so a
navigation does not need a preflight. A blocked request loses analytics, not
the tour.

## Consequences

- No cookies, no fingerprinting, and no third-party analytics dependency.
- The dashboard can show honest per-step numbers without a separate pipeline.
- A public key plus an allowed origin can write events; a forged origin can
  inflate numbers. Analytics is not a security boundary.
- Deleting a flow, environment, or project cascades its runs and events.
- A future identify call will attach `end_users.external_id`; the event itself
  still does not need to carry PII.
