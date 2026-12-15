# @onboarding/picker

Element picker that runs **inside the customer's application** through the SDK.
There is no Chrome extension in this product.

Milestone 0 contains the scoring rules that decide which selector to store:

- `buildCandidateDrafts` — candidate selectors for an element snapshot.
- `scoreSelector` / `healthForScore` — deterministic scoring and health labels.
- `isStableClassName` — rejects hashed/generated class names.

Not implemented yet: the overlay, click capture, and the `postMessage` bridge
to the dashboard (contract already defined in `@onboarding/schemas`).

The picker must stay framework-independent: no React import, no dependency on
the dashboard app.
