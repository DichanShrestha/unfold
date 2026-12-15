# 0013 — Completion rules are authored in the draft and enforced by the runtime

**Status:** Accepted

## Context

A step that only ends on a Next button teaches the visitor nothing about the
product. The schema always allowed `completion.type` (`button`,
`target_click`, `event`, `route_reached`), but the runtime ignored it and the
editor could not set it. The product needs steps that finish when the user
actually does the thing — clicks the highlighted button, triggers a real app
event, or reaches a page.

Two questions had to be answered: where the rule is stored, and what a visitor
sees while the rule is pending.

## Decision

**The rule is draft data, published into the snapshot.** `flow_steps` gained
`completion_route`, next to `completion_type` and `completion_event`; the
editor writes all three. Publishing copies them into `flow_versions.definition`
and the shared Zod contract rejects malformed rules before a version is
written. Nothing about the runtime reads draft rows, so an in-flight run keeps
the rule it was published with.

**Malformed rules fail at publish, not at click time.**

- `event` requires an event name (1–120 characters).
- `target_click` requires a step with a target element.
- `route_reached` requires a path starting with `/`, and that path may not be
  the step's own route. Otherwise the step would complete the moment it
  rendered.

**A rule-based step has no Next button.** The tooltip and the centered card
render Back plus a hint — "Click the highlighted element", "Waiting for the app
event …", "Continue to … to finish this step". A Next button would let the
visitor (and the funnel) claim a completion that never happened, which is worse
than a slower step.

**The runtime listens in three narrow places.**

- `target_click`: one capture-phase `click` listener on `document`, matched
  against the tracked element. Capture means the completion still fires when
  the element is a link that navigates.
- `event`: `handle.track(name)` for apps that keep the handle, and a
  `CustomEvent("onboarding:event", { detail: { name } })` on `window` for apps
  that do not. The event name is compared exactly and only the current step can
  match, so a stale or duplicated dispatch is a no-op.
- `route_reached`: `watchPath` and the load-time evaluation check the
  completion path *before* the "the step's route does not match" pause. Arriving
  at the destination is the goal, not the back-button case that the pause rule
  protects.

**Back stays available.** It is a ghost button, not a completion: the visitor
can retreat, and the funnel still records only real completions.

## Consequences

- Analytics stay honest: `step_completed` is emitted only by the rule, so a
  step's funnel means what it says.
- Completion rules are version-scoped by construction and rollback-safe.
- A typo in an event name is a silent, permanent wait. The editor exposes the
  name as code-styled text and the publish contract only enforces shape, not
  that the host app ever dispatches it. This is the main usability risk and is
  listed in `docs/risks.md`; a preview (Milestone 7) is the mitigation.
- `route_reached` depends on the completion path existing. The runtime does not
  verify reachability; it only compares `location.pathname`.
- Rules are not combinable: a step has exactly one rule. "Click this OR reach
  that" would need a new contract and was deliberately left out.
