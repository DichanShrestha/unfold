# @onboarding/runtime

Framework-independent runtime for published onboarding flows.

Milestone 0 contains only pure, testable pieces:

- `matchRoute` / `normalizePath` — route matching for same-origin multi-route journeys.
- `rankCandidates` / `selectPreferredCandidate` — shared selector fallback order.

Not implemented yet: mounting spotlights, resuming a run across route changes
and full page loads, and sending events. Those arrive in the runtime milestone
and require the delivery API to exist first.

The runtime must never import React, Next.js, or anything from `packages/ui`.
