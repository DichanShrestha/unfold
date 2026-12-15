# ADR 0005 — Anonymous-first end-user identity, with optional identification

**Status:** Accepted

## Context

Basic onboarding must work before a customer integrates their own auth. At the
same time, customers who do have authenticated users need targeting and
continuity later. Collecting emails or IPs automatically would create a privacy
problem we do not need to solve.

## Decision

- **Anonymous by default.** The runtime generates a random visitor id
  (`anonymousId`) on first load, stored locally and scoped to one
  project/environment. It is not derived from any personal data.
- **Identified is opt-in.** `identify(externalId, traits?)` attaches the
  customer's own user id. It is stored as an opaque string, scoped to the same
  environment, and never parsed.
- **Traits are optional and explicit.** Only what the customer passes is stored;
  we never infer or collect them.
- **Reset on logout/switch.** `resetIdentity()` rotates the anonymous id and
  detaches the external id and traits, so the browser becomes a new visitor. It
  never deletes flows or historical analytics.
- **No automatic PII.** No email, IP, user agent profile, or fingerprinting.
- **Data model now, targeting later.** `EndUser` exists in the Milestone 1
  schema with both id forms and a JSON traits column, even though audience
  targeting is not implemented yet.

## Consequences

- Customers can ship onboarding without touching their auth system.
- One browser can legitimately produce several identities (anonymous → identified
  → reset), so analytics must group by `endUserId`, not by anonymous id alone.
- `identify()` needs a documented merge rule for the anonymous history it
  inherits. Current plan: keep the same `EndUser` row and attach the external id
  to it, so runs before and after identification stay together.
- Anonymous ids are meaningless across environments by design, which keeps
  testing and production data separate.
