# ADR 0002 — The picker is SDK-only; there is no browser extension

**Status:** Accepted — transport superseded by ADR 0008

## Context

The original research brief assumed a Chrome extension for element picking.
Extensions require store review, per-browser ports, broad host permissions, and
a separate build — all of which slow down the core loop: pick an element, attach
a step, publish.

## Decision

Ship the picker inside the customer's own app as part of the runtime SDK. The
dashboard opens the customer's app with `?onboarding_picker=<sessionId>`, the
SDK renders the overlay, and the selection returns over `postMessage` to the
allow-listed dashboard origin. Messages are validated against the shared Zod
contract.

## Consequences

- No store review, no permission prompt, one codebase.
- The picker can only run on pages that load the SDK. Customers must install it
  before authoring — onboarding for onboarding.
- Security depends on a short-lived single-use session, origin checks on both
  sides, and persisting selections through the dashboard's authenticated API
  (never from the customer's page).
- A bookmarklet remains a possible fallback; an extension is not planned.
