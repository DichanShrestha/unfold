import { startRuntime as runtimeStart } from "@onboarding/runtime";
import { startPicker as pickerStart } from "@onboarding/picker";
import type {
  PickerHandle,
  RuntimeHandle,
  RuntimeOptions,
  StartPickerOptions,
} from "./types";

/**
 * @mavcue/sdk
 *
 * The customer-facing entry point. Everything a customer app needs is here:
 *
 * - `install` — one call that boots the right thing for this page load: the
 *   picker when a session was handed over, the draft when a preview token is
 *   present, otherwise the published tours and the floating Help launcher.
 * - `startRuntime` — the published-tour runtime on its own, if an app wants to
 *   own the lifecycle.
 * - `startPicker` — the visual element picker on its own.
 *
 * The runtime and the picker only read the DOM and `location.pathname`. They
 * are framework-agnostic: the same code runs in React, Next.js, Vue, Svelte or
 * a server-rendered page.
 */

/**
 * Thin wrappers rather than straight re-exports: the declaration file then
 * names only this package's own types and never `@onboarding/runtime`, which a
 * customer cannot resolve. The argument types are identical to the
 * implementation's, which `src/types.ts` proves at compile time.
 */
export function startRuntime(options: RuntimeOptions): RuntimeHandle {
  return runtimeStart(options);
}

export function startPicker(options: StartPickerOptions): PickerHandle {
  return pickerStart(options);
}

export { install } from "./install";
export type {
  InstallHandle,
  InstallMode,
  InstallOptions,
  PickerOutcome,
} from "./install";
export type {
  LauncherConfig,
  LauncherEvent,
  LauncherEventName,
  LauncherPosition,
  PickerHandle,
  RouteExclusion,
  RouteRule,
  RuntimeEvent,
  RuntimeEventName,
  RuntimeHandle,
  RuntimeOptions,
  StartPickerOptions,
  StartSource,
  StartTourOptions,
  StartTourResult,
} from "./types";
