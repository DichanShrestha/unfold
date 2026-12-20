import type {
  LauncherConfig as InternalLauncherConfig,
  LauncherEvent as InternalLauncherEvent,
} from "@onboarding/launcher";
import type {
  RuntimeEvent as InternalRuntimeEvent,
  RuntimeHandle as InternalRuntimeHandle,
  RuntimeOptions as InternalRuntimeOptions,
  StartSource as InternalStartSource,
  StartTourOptions as InternalStartTourOptions,
  StartTourResult as InternalStartTourResult,
} from "@onboarding/runtime";
import type {
  PickerHandle as InternalPickerHandle,
  StartPickerOptions as InternalStartPickerOptions,
} from "@onboarding/picker";

/**
 * The published API surface, written out in full.
 *
 * Re-exporting the internal packages' types would put `@onboarding/runtime` in
 * the declaration file a customer downloads, and their TypeScript has no such
 * package. Restating the contract here also means the public API is deliberate:
 * an internal option can be added without appearing in the SDK's types (and so
 * without a semver break), and the assertions at the bottom make the build fail
 * if the two ever disagree about what is required.
 */

export type StartSource = "automatic" | "manual" | "launcher";

export type RuntimeEventName =
  | "flow_started"
  | "guide_selected"
  | "step_viewed"
  | "step_completed"
  | "step_skipped"
  | "target_missing"
  | "flow_completed"
  | "flow_dismissed"
  | "flow_paused"
  | "flow_resumed";

export type RuntimeEvent = {
  name: RuntimeEventName;
  flowId: string;
  stepId?: string;
  route: string;
  /** Present on `flow_started` and carried by the run's events when known. */
  source?: StartSource;
};

export type RouteRule = {
  pattern: string;
  match: "exact" | "prefix" | "glob";
};

/**
 * A route to keep Mavcue off: a plain string (glob-matched against the
 * pathname) or an explicit route rule.
 */
export type RouteExclusion = string | RouteRule;

export type RuntimeOptions = {
  /** Public environment key. Not a secret; safe in the browser. */
  projectKey?: string;
  /** Origin of the Mavcue dashboard, e.g. `https://app.mavcue.com`. */
  apiOrigin: string;
  /** Previews one draft behind a short-lived capability instead of the live flows. */
  preview?: { token: string };
  /** Diagnostic hook; never receives page content. */
  onEvent?: (event: RuntimeEvent) => void;
  /**
   * Optional client-side navigation hook (for example Next.js `router.push`).
   * When set, a step on another route transitions without a full page reload.
   */
  navigate?: (path: string) => void | Promise<void>;
  /** Optional preload hook for the next cross-route step (e.g. `router.prefetch`). */
  prefetch?: (path: string) => void;
  /** Allow the runtime to run inside an iframe (for embedded previews). */
  allowInFrame?: boolean;
  /**
   * Routes where the runtime must stay completely inactive: no flow fetch,
   * no automatic or manual start, and no injected UI. Plain strings are
   * glob-matched (`"/"`, `"/login"`, `"/blog/**"`); rule objects can use
   * `exact`, `prefix` or `glob`.
   */
  excludeRoutes?: readonly RouteExclusion[];
};

export type StartTourOptions = {
  /** Attribution for the run. Public callers normally omit it. */
  source?: "manual" | "launcher";
};

export type StartTourResult =
  | {
      ok: true;
      flowId: string;
      /** A fresh run was created after the guide was completed or dismissed. */
      replayed: boolean;
      /** An existing in-progress run for this guide was resumed. */
      resumed: boolean;
      /** This guide was already on screen; nothing changed. */
      alreadyRunning: boolean;
    }
  | {
      ok: false;
      reason:
        | "not_ready"
        | "not_found"
        | "unavailable"
        | "incompatible"
        | "busy"
        | "wrong_route"
        | "excluded_route"
        | "preview_mode"
        | "destroyed";
      /** The guide currently holding the screen when `reason` is `busy`. */
      activeFlowId?: string;
    };

export type RuntimeHandle = {
  /** Continue a tour that was paused by browser back/forward. */
  resume: () => void;
  /** Signals a host-app event; a step waiting for that name completes. */
  track: (name: string) => void;
  /**
   * Starts one published guide by id. A completed or dismissed guide is
   * replayed as a fresh run; another active guide is never interrupted.
   */
  start: (
    flowId: string,
    startOptions?: StartTourOptions,
  ) => Promise<StartTourResult>;
  /** Removes every injected node and listener. */
  destroy: () => void;
};

export type PickerHandle = {
  destroy: () => void;
};

export type StartPickerOptions = {
  /** Origin of the Mavcue dashboard that created the session. */
  dashboardOrigin: string;
  /** Short-lived picker capability from the handoff URL. */
  sessionId: string;
  /** Called once the dashboard has stored the selection. */
  onSaved?: (result: { projectId: string; stepPosition: number }) => void;
  /** Called when the user closes the overlay. */
  onClose?: () => void;
};

export type LauncherPosition =
  | "bottom-right"
  | "bottom-left"
  | "top-right"
  | "top-left";

export type LauncherConfig = {
  /** Corner for the floating Help button. Default `"bottom-right"`. */
  position?: LauncherPosition;
  /** Button text. Default `"Help"`. */
  label?: string;
  /** Panel heading. Default `"What would you like help with?"`. */
  title?: string;
};

export type LauncherEventName = "launcher_opened" | "guide_selected";

export type LauncherEvent =
  | { name: "launcher_opened"; route: string }
  | {
      name: "guide_selected";
      flowId: string;
      route: string;
      suggested: boolean;
      stepCount: number;
    };

/* --------------------------------------------------- contract assertions */

/* eslint-disable @typescript-eslint/no-unused-vars -- compile-time assertions */

type Assert<T extends true> = T;

/**
 * Each pair must be assignable in both directions: the public types cannot
 * require a field the implementation does not accept (`Public extends
 * Internal`), and cannot silently drop one the implementation requires
 * (`Internal extends Public`). Adding a required internal option therefore
 * fails `npm run typecheck` here instead of surfacing as a customer bug.
 */
type _RuntimeOptionsInSync = [
  Assert<RuntimeOptions extends InternalRuntimeOptions ? true : false>,
  Assert<InternalRuntimeOptions extends RuntimeOptions ? true : false>,
];
type _RuntimeEventInSync = [
  Assert<RuntimeEvent extends InternalRuntimeEvent ? true : false>,
  Assert<InternalRuntimeEvent extends RuntimeEvent ? true : false>,
];
type _RuntimeHandleInSync = [
  Assert<RuntimeHandle extends InternalRuntimeHandle ? true : false>,
  Assert<InternalRuntimeHandle extends RuntimeHandle ? true : false>,
];
type _StartSourceInSync = [
  Assert<StartSource extends InternalStartSource ? true : false>,
  Assert<InternalStartSource extends StartSource ? true : false>,
];
type _StartTourOptionsInSync = [
  Assert<StartTourOptions extends InternalStartTourOptions ? true : false>,
  Assert<InternalStartTourOptions extends StartTourOptions ? true : false>,
];
type _StartTourResultInSync = [
  Assert<StartTourResult extends InternalStartTourResult ? true : false>,
  Assert<InternalStartTourResult extends StartTourResult ? true : false>,
];
type _PickerOptionsInSync = [
  Assert<StartPickerOptions extends InternalStartPickerOptions ? true : false>,
  Assert<InternalStartPickerOptions extends StartPickerOptions ? true : false>,
];
type _PickerHandleInSync = [
  Assert<PickerHandle extends InternalPickerHandle ? true : false>,
  Assert<InternalPickerHandle extends PickerHandle ? true : false>,
];
type _LauncherConfigInSync = [
  Assert<LauncherConfig extends InternalLauncherConfig ? true : false>,
  Assert<InternalLauncherConfig extends LauncherConfig ? true : false>,
];
type _LauncherEventInSync = [
  Assert<LauncherEvent extends InternalLauncherEvent ? true : false>,
  Assert<InternalLauncherEvent extends LauncherEvent ? true : false>,
];
