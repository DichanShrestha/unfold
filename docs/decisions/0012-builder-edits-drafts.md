# 0012 — The builder edits drafts; publishing is still the only write to history

**Status:** Accepted

## Context

Once a tour is running, the dashboard needs to rename it, change the copy,
adjust placement, reorder steps, and remove a step. The draft is relational
(`flows`, `flow_steps`), the live tour is an immutable `flow_versions` JSON
snapshot, and `flows.active_version_id` decides what customers receive.

That leaves a question: should an edit update the live snapshot, or only the
draft?

## Decision

**Every builder action writes the draft only.** Renaming a flow, editing a
step's title/body/placement/progress toggle, reordering, and deleting all
change `flows` or `flow_steps`. `flow_versions` is untouched, so a running tour
and every historical snapshot stay valid. The project page and the editor say
"Publish a new version to update the live tour" after a save.

**A step edit is scoped through the flow to the project and the caller's
membership in one query.** A guessed step id from another workspace finds
nothing. The action then updates by primary key.

**Ordering is a swap under a unique constraint.** `flow_steps` is unique on
`(flow_id, position)`. Moving a step parks it on `-1`, moves the neighbour into
the vacated position, then sets the moved step. Deleting closes the gap by
walking the remaining steps ascending and assigning `0..n-1`; because every new
position is lower than the old one, the unique constraint never sees a
duplicate.

**Step copy is optional.** An empty title falls back to the flow name in the
runtime, and an empty body renders nothing. The editor does not invent copy;
it exposes what the runtime already understands.

## Consequences

- Draft edits are safe while traffic runs and are reversible by publishing a
  new version or by making an older one live.
- Reordering is a series of writes, not a computed rank. It is simple and
  constraint-safe, but O(n) per move. A future drag-and-drop editor with
  fractional ranks would change this.
- Two editors on the same flow are last-write-wins. There is no optimistic
  version check or presence indicator yet; that is acceptable for a
  single-tenant early product and is a documented risk.
- The editor cannot create a step from scratch or change its route/selector.
  Those still come from the picker, because a step without a real target is
  the failure mode this product exists to avoid.
