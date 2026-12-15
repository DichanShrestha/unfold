# ADR 0003 — Relational drafts, immutable published snapshots

**Status:** Accepted

## Context

A builder needs frequent partial writes (reorder steps, edit one step, save
progress). A runtime needs a stable document it can fetch and render exactly as
the author published it, even while editing continues.

## Decision

- Draft state is relational: `flows` and `flow_steps`.
- Publishing validates the draft with `publishedFlowDefinitionSchema` and writes
  an immutable row into `flow_versions.definition`.
- The runtime reads only the latest published version.
- Publishing increments a per-flow version and never mutates older rows.

## Consequences

- Live runs never observe an in-progress edit; rollback repoints traffic.
- Draft and published shapes must be mapped explicitly — one deliberate mapping
  function instead of a magic shared schema.
- Storage grows with every publish, which is acceptable and enables history.
- The shared schema carries `SCHEMA_VERSION`, so a runtime can refuse a
  definition it does not understand.
