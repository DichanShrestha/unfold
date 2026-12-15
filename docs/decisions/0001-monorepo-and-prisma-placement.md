# ADR 0001 — npm workspaces, with Prisma kept inside `apps/web`

**Status:** Accepted

## Context

The repository started as a single `create-next-app` project with a committed
`package-lock.json`. The product needs a dashboard, a demo app that behaves like
a customer application, and shareable runtime/picker/schema packages.

## Decision

Use npm workspaces (`apps/*`, `packages/*`) and keep one lockfile. Do not create
a `packages/db` package: only `apps/web` talks to the database, and a second
consumer would force an abstraction before there is a second use case.

Internal dependencies use `"*"`, which npm resolves from the workspace.

## Consequences

- One `npm install`, one lockfile, no extra package manager.
- `apps/demo` can still depend on nothing from the workspace, which is what
  makes CSS leakage visible.
- If a delivery API is later split into its own app, Prisma moves then — with a
  real second consumer to design for.
