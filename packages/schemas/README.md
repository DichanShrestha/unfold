# @onboarding/schemas

Shared Zod contracts for flows, runtime events, and picker messages.

- `flow.ts` — draft step types and the immutable `PublishedFlowDefinition` document.
- `events.ts` — the narrow event stream the runtime is allowed to send.
- `picker.ts` — the `postMessage` contract between the in-app picker and the dashboard.

`SCHEMA_VERSION` is bumped whenever a published definition changes shape in a
way older runtimes cannot read. Runtimes must refuse newer versions rather than
guessing.

Zod is a runtime dependency here, so this package is safe to import from apps,
the browser runtime, and server code.
