# 0010 — Active version pointer and rollback

**Status:** Accepted

## Context

Milestone 3 made publishing append-only: every publish writes a new immutable
`flow_versions` row, and delivery served the newest row per published flow.
That was enough to prove the runtime, but it left no way to undo a bad publish
except to republish the old content as a new version, and it made "the latest
row" the implicit source of truth for what customers run.

Two questions needed a decision:

1. How does a rollback work without mutating history?
2. What does a run in progress see when the live version changes?

## Decision

**`flows.active_version_id` points at the snapshot customers receive.**
Publishing writes the snapshot and moves the pointer in one transaction. A
rollback is an `UPDATE` of that pointer, not a new snapshot and not a data
migration. The pointer is `UNIQUE` and nullable; `ON DELETE SET NULL` means
deleting a version leaves the flow published with no live snapshot instead of
breaking the row.

**Delivery reads the pointer, with a latest-version fallback.** Flows published
before the column existed still have `active_version_id = NULL`; the migration
backfilled them, and `getPublishedFlows` falls back to the newest snapshot if
the pointer is ever null. A malformed active snapshot is still skipped rather
than failing the whole environment.

**The project page shows the newest 20 versions with a "Make live" action.**
Only the pointer moves, so older versions stay available to roll forward again.
The funnel is labelled with its version because numbers from different
snapshots describe different journeys.

**A loaded document keeps the definition it started with.** The runtime fetches
once and holds the definition in memory, so a publish during a visit cannot
change the current step. A reload asks delivery again and therefore follows
the pointer. If the stored step id is no longer in the active snapshot, the
runtime continues at the first step the run has not completed instead of
replaying the tour from step one. True per-run version pinning (serving a run's
original snapshot by id) is deliberately not built yet.

## Consequences

- Rollback is instant for new requests and does not create a version. The
  version list is an audit trail, not a stack.
- Deleting a version that is live clears the pointer; the flow stays
  `PUBLISHED` but delivers nothing until another version is made live.
- Analytics is version-scoped, so rolling back switches the funnel to the
  older snapshot's numbers rather than mixing them.
- Runs are not pinned across reloads. That is acceptable while tours are a few
  steps long and a reload is a fresh request; it must be revisited before
  customers edit flows while traffic is high.
