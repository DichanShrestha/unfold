import type {
  RuntimeEvent as InternalRuntimeEvent,
  RuntimeHandle as InternalRuntimeHandle,
  RuntimeOptions as InternalRuntimeOptions,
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

export type RuntimeEventName =
  | "flow_started"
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
};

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
};

export type RuntimeHandle = {
  /** Continue a tour that was paused by browser back/forward. */
  resume: () => void;
  /** Signals a host-app event; a step waiting for that name completes. */
  track: (name: string) => void;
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
type _PickerOptionsInSync = [
  Assert<StartPickerOptions extends InternalStartPickerOptions ? true : false>,
  Assert<InternalStartPickerOptions extends StartPickerOptions ? true : false>,
];
type _PickerHandleInSync = [
  Assert<PickerHandle extends InternalPickerHandle ? true : false>,
  Assert<InternalPickerHandle extends PickerHandle ? true : false>,
];
