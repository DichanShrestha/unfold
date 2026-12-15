# ADR 0006 — Browser navigation pauses a run; it never replays steps

**Status:** Accepted

## Context

Tours span routes. Users press back, forward, or open a link mid-flow. Two
behaviours were possible:

1. Replay: treat history navigation as "go back a step" and re-show previous
   steps. This fights the browser, can loop, and makes a completed flow restart.
2. Pause: keep the user's progress, stop drawing the tour, and offer Resume.

## Decision

**Pause.** Specifically:

- The current step and the completed-step list are preserved; nothing is
  replayed or reset.
- The run is marked `paused` with `pausedReason: "browser_history"` and a
  timestamp. No overlay is rendered while paused.
- The user continues through an explicit **Resume** action.
- Previous/Next inside the tour are intentional step navigation and are
  independent of history; they never pause the run.
- Navigation started by the tour (a step CTA, or waiting for an expected route)
  keeps the run active and does not pause it.
- A completed flow never restarts because of a history change.

The executable contract lives in `packages/runtime/src/run-state.ts`
(`pauseRun`, `resumeRun`, `shouldAutoResume`, `canStartFlow`) and the persisted
shape in `flowRunStateSchema`.

## Consequences

- The runtime must know whether a navigation was tour-initiated. That is a flag
  set before it navigates, not a heuristic based on timing.
- The first runtime does not auto-resume: even a `browser_history` pause waits
  for the user's explicit **Resume**. `shouldAutoResume` stays in the contract
  in case a later milestone wants a narrow exception, but it is not used today.
- Users can abandon a paused run by navigating on; it expires via `expiresAt`
  rather than resuming days later.
- Once event ingestion lands, analytics will receive `flow_paused` /
  `flow_resumed`, so drop-off caused by history navigation is visible instead
  of hidden. The runtime currently only exposes these through its `onEvent`
  hook.
