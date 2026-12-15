/**
 * @onboarding/runtime
 *
 * Milestone 0: shared route matching and selector ranking only.
 * Milestone 1 adds the executable run-state contract for pause/resume.
 * The SDK entry point (mounting spotlights, resuming runs across routes,
 * sending events) is intentionally not implemented yet — see docs/roadmap.md.
 */
export { matchRoute, normalizePath } from "./route";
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
  pauseRun,
  resumeRun,
  shouldAutoResume,
  type PauseReason,
} from "./run-state";
