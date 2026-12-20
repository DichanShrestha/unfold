/**
 * @onboarding/runtime
 *
 * Milestone 0: shared route matching and selector ranking.
 * Milestone 1: the executable run-state contract for pause/resume.
 * Milestone 3: `startRuntime`, the DOM-only SDK that fetches published flows
 * from the delivery API and renders spotlight tooltips inside a customer app.
 */
export { isRouteExcluded, matchRoute, normalizePath } from "./route";
export type { RouteExclusion } from "./route";
export {
  rankCandidates,
  resolveTarget,
  selectPreferredCandidate,
  STRATEGY_PRIORITY,
  type RankedCandidate,
  type ResolvedTarget,
} from "./selector";
export {
  canStartFlow,
  completeRun,
  pauseRun,
  resumeRun,
  shouldAutoResume,
  type PauseReason,
} from "./run-state";
export {
  startRuntime,
  type RuntimeEvent,
  type RuntimeHandle,
  type RuntimeOptions,
  type StartSource,
  type StartTourOptions,
  type StartTourResult,
} from "./sdk";
