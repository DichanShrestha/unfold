import type { FlowRunState } from "@onboarding/schemas";

/**
 * Browser back/forward PAUSES a run. It never replays completed steps and it
 * never restarts a finished flow.
 *
 * The runtime distinguishes two kinds of navigation:
 * - Tour-initiated (a step CTA, or the runtime waiting for a route it expects):
 *   the run stays active and continues from the same step.
 * - User-initiated (back/forward buttons, address bar, an unrelated link):
 *   the run is paused, its step and completed steps are preserved, and the
 *   user gets an explicit Resume action.
 *
 * These functions are pure so the state machine can be tested without a DOM.
 */

export type PauseReason = NonNullable<FlowRunState["pausedReason"]>;

export function pauseRun(
  state: FlowRunState,
  reason: PauseReason,
  now: string = new Date().toISOString(),
): FlowRunState {
  if (state.status !== "active") {
    return state;
  }

  return { ...state, status: "paused", pausedReason: reason, pausedAt: now, updatedAt: now };
}

export function resumeRun(
  state: FlowRunState,
  route: string,
  now: string = new Date().toISOString(),
): FlowRunState {
  if (state.status === "completed") {
    return state;
  }

  return {
    ...state,
    status: "active",
    pausedReason: undefined,
    pausedAt: undefined,
    lastRoute: route,
    updatedAt: now,
  };
}

/**
 * Called after a route settles. A run resumes only when it is paused *and* the
 * new route is the route its current step belongs to; otherwise it stays
 * paused instead of drawing a step on the wrong page.
 */
export function shouldAutoResume(
  state: FlowRunState,
  currentRoute: string,
  stepRouteMatches: boolean,
): boolean {
  return (
    state.status === "paused" &&
    state.pausedReason === "browser_history" &&
    stepRouteMatches &&
    currentRoute === state.lastRoute
  );
}

/**
 * A completed flow must never restart because history changed. This is the
 * single guard the runtime consults before loading a flow for a route.
 */
export function canStartFlow(
  state: { completedAt?: string | null } | null,
): boolean {
  return state?.completedAt == null;
}

/** Marks the run finished and remembers when, so it is never replayed. */
export function completeRun(
  state: FlowRunState,
  now: string = new Date().toISOString(),
): FlowRunState {
  return {
    ...state,
    status: "completed",
    completedAt: now,
    pausedReason: undefined,
    pausedAt: undefined,
    updatedAt: now,
  };
}
