import { startRuntime, type RuntimeHandle as RuntimeHandleInternal } from "@onboarding/runtime";
import { startPicker } from "@onboarding/picker";
import { startLauncher } from "@onboarding/launcher";
import type {
  LauncherConfig,
  LauncherEvent,
  PickerHandle,
  RouteExclusion,
  RuntimeEvent,
  StartTourResult,
} from "./types";

/**
 * The one-call integration.
 *
 * A customer app should not have to reimplement the plumbing that Mavcue's own
 * demo app does by hand — reading the picker handoff out of the URL, keeping it
 * across a full page load, adopting a preview capability, and deciding that the
 * picker and the live tour must never run at the same time. `install` is that
 * plumbing, packaged.
 *
 * It is intentionally imperative and browser-only: it touches `window`,
 * `document` and `sessionStorage` the moment it is called, so it belongs in a
 * `useEffect` (React) or `onMounted` (Vue) — never at module scope during SSR.
 */

const PICKER_HASH_KEY = "onboarding_picker";
const PICKER_STORAGE_KEY = "onboarding:picker";
const PICKER_ORIGIN_KEY = "dashboard_origin";
const PREVIEW_HASH_KEY = "onboarding_preview";
const PREVIEW_STORAGE_KEY = "onboarding:preview";
const PICKER_TTL_MS = 30 * 60 * 1000;

export type InstallMode = "runtime" | "preview" | "picker" | "idle";

export type PickerOutcome = "saved" | "closed";

export type InstallOptions = {
  /**
   * Public environment key from the Mavcue dashboard (Overview → Install).
   * Public by design: it identifies an environment, it does not authorise
   * anything.
   */
  projectKey?: string;
  /** Origin of the Mavcue dashboard, e.g. `https://app.mavcue.com`. */
  apiOrigin: string;
  /** Adopt `#onboarding_preview=<token>` links. Defaults to `true`. */
  preview?: boolean;
  /** Adopt `#onboarding_picker=<id>` handoffs. Defaults to `true`. */
  picker?: boolean;
  /** Diagnostic hook for tour events. Receives no page content. */
  onEvent?: (event: RuntimeEvent) => void;
  /**
   * Optional client-side navigation hook (for example Next.js `router.push`).
   * When set, a step on another route transitions without a full page reload.
   */
  navigate?: (path: string) => void | Promise<void>;
  /** Optional preload hook for the next cross-route step (e.g. `router.prefetch`). */
  prefetch?: (path: string) => void;
  /**
   * Called once the URL has been inspected: the draft token when this tab is a
   * preview, otherwise `null`. Render a banner when it is set.
   */
  onPreview?: (token: string | null) => void;
  /**
   * Called each time a step is saved (`"saved"`) and when the picker is closed
   * (`"closed"`), so an app can update its own UI.
   */
  onPicker?: (outcome: PickerOutcome) => void;
  /**
   * Floating in-app help launcher. Enabled by default when a `projectKey` is
   * present; pass `false` to inject nothing, or an object to change the
   * position, button label or panel heading.
   */
  launcher?: boolean | LauncherConfig;
  /** Diagnostic hook for launcher interactions; never receives page content. */
  onLauncherEvent?: (event: LauncherEvent) => void;
  /** Allow the runtime to run inside an iframe (for embedded previews). */
  allowInFrame?: boolean;
  /**
   * Routes where Mavcue stays completely absent: the tour runtime does not
   * fetch or start, and the Help launcher is not mounted, fetched or shown.
   * Plain strings are glob-matched against the pathname (`"/"`, `"/login"`,
   * `"/blog/**"`); rule objects can choose `exact`, `prefix` or `glob`.
   */
  excludeRoutes?: readonly RouteExclusion[];
};

export type InstallHandle = {
  mode: InstallMode;
  /** The preview capability this tab adopted, if any. */
  previewToken: string | null;
  /**
   * Starts one published guide by id. Same behaviour as `startRuntime`: a
   * completed or dismissed guide is replayed as a fresh run and another active
   * guide is never interrupted.
   */
  start: (flowId: string) => Promise<StartTourResult>;
  /** Opens the help launcher if it is enabled for this page. */
  openLauncher: () => void;
  /** Closes the help launcher. */
  closeLauncher: () => void;
  /** Removes every injected node and listener. Safe to call twice. */
  destroy: () => void;
};

type PickerHandoff = {
  sessionId: string;
  dashboardOrigin: string;
  savedAt: number;
};

function hashParams(): URLSearchParams {
  return new URLSearchParams(window.location.hash.replace(/^#/, ""));
}

function stripPreviewHash(): void {
  const hash = hashParams();
  hash.delete(PREVIEW_HASH_KEY);

  const fragment = hash.toString();

  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${window.location.search}${fragment ? `#${fragment}` : ""}`,
  );
}

function readPreviewToken(enabled: boolean): string | null {
  if (!enabled) {
    return null;
  }

  const fromHash = hashParams().get(PREVIEW_HASH_KEY);

  try {
    if (fromHash) {
      window.sessionStorage.setItem(PREVIEW_STORAGE_KEY, fromHash);
      // The token is a bearer capability: keep it in this tab's storage, not
      // in the address bar someone might screenshot or share. Only strip the
      // hash once storage succeeded, so the hash remains the fallback when
      // storage is blocked.
      stripPreviewHash();
      return fromHash;
    }

    return window.sessionStorage.getItem(PREVIEW_STORAGE_KEY);
  } catch {
    // Storage can be blocked (Safari private mode, embedded webviews). The hash
    // still covers this page load.
    return fromHash;
  }
}

function writePickerHandoff(handoff: PickerHandoff): void {
  try {
    window.sessionStorage.setItem(PICKER_STORAGE_KEY, JSON.stringify(handoff));
  } catch {
    // Without storage the session lives for this page load only.
  }
}

function clearPickerHandoff(): void {
  try {
    window.sessionStorage.removeItem(PICKER_STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}

function storedPickerHandoff(): PickerHandoff | null {
  try {
    const raw = window.sessionStorage.getItem(PICKER_STORAGE_KEY);

    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<PickerHandoff>;

    if (
      typeof parsed.sessionId !== "string" ||
      typeof parsed.dashboardOrigin !== "string" ||
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt > PICKER_TTL_MS
    ) {
      clearPickerHandoff();
      return null;
    }

    return {
      sessionId: parsed.sessionId,
      dashboardOrigin: parsed.dashboardOrigin,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

/**
 * The handoff arrives in the fragment (it is a bearer capability, and fragments
 * are not sent in `Referer` or access logs). The query fallback keeps links made
 * before the fragment handoff working.
 */
function readPickerHandoff(
  enabled: boolean,
  dashboardOrigin: string,
): PickerHandoff | null {
  if (!enabled) {
    return null;
  }

  const hash = hashParams();
  const query = new URLSearchParams(window.location.search);
  const sessionId = hash.get(PICKER_HASH_KEY) ?? query.get(PICKER_HASH_KEY);

  if (!sessionId) {
    return storedPickerHandoff();
  }

  const handoff: PickerHandoff = {
    sessionId,
    dashboardOrigin:
      hash.get(PICKER_ORIGIN_KEY) ??
      query.get(PICKER_ORIGIN_KEY) ??
      dashboardOrigin,
    savedAt: Date.now(),
  };

  writePickerHandoff(handoff);

  return handoff;
}

/** Removes the capability from the address bar without adding a history entry. */
function stripHandoffFromUrl(): void {
  const query = new URLSearchParams(window.location.search);
  const hash = hashParams();

  for (const key of [PICKER_HASH_KEY, PICKER_ORIGIN_KEY]) {
    query.delete(key);
    hash.delete(key);
  }

  hash.delete(PREVIEW_HASH_KEY);

  const search = query.toString();
  const fragment = hash.toString();

  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${search ? `?${search}` : ""}${fragment ? `#${fragment}` : ""}`,
  );
}

let active: InstallHandle | null = null;

function idle(): InstallHandle {
  return {
    mode: "idle",
    previewToken: null,
    start: async () => ({ ok: false, reason: "not_ready" }),
    openLauncher() {},
    closeLauncher() {},
    destroy() {},
  };
}

function unavailableStart(previewToken: string | null) {
  return async (): Promise<StartTourResult> => ({
    ok: false,
    reason: previewToken ? "preview_mode" : "not_ready",
  });
}

/**
 * Boots whichever of the three modes this page load is for: the picker when a
 * session was handed over, the draft when a preview token is present, otherwise
 * the published flows.
 */
export function install(options: InstallOptions): InstallHandle {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return idle();
  }

  if (!options.apiOrigin) {
    console.warn("[mavcue] install() needs an apiOrigin");
    return idle();
  }

  active?.destroy();

  const previewToken = readPreviewToken(options.preview !== false);
  options.onPreview?.(previewToken);

  const pickerHandoff = readPickerHandoff(
    options.picker !== false,
    options.apiOrigin,
  );

  if (pickerHandoff) {
    stripHandoffFromUrl();

    let picker: PickerHandle | null = null;

    try {
      picker = startPicker({
        sessionId: pickerHandoff.sessionId,
        dashboardOrigin: pickerHandoff.dashboardOrigin,
        onSaved: () => {
          // A picker session can save several steps and survive route changes,
          // so the handoff stays until the user explicitly closes the overlay.
          options.onPicker?.("saved");
        },
        onClose: () => {
          clearPickerHandoff();
          options.onPicker?.("closed");
        },
      });
    } catch (error) {
      // A session that cannot start must not leave the host app without its
      // runtime, so fall through to the normal tour below.
      console.error("[mavcue] could not start the picker", error);
      clearPickerHandoff();
    }

    if (picker !== null) {
      const handle: InstallHandle = {
        mode: "picker",
        previewToken,
        start: unavailableStart(previewToken),
        openLauncher() {},
        closeLauncher() {},
        destroy: () => {
          picker?.destroy();
          if (active === handle) {
            active = null;
          }
        },
      };

      active = handle;

      return handle;
    }
  }

  if (!previewToken && !options.projectKey) {
    console.warn("[mavcue] install() needs a projectKey or a preview token");
    return idle();
  }

  let runtime: RuntimeHandleInternal | null = null;

  try {
    runtime = startRuntime({
      apiOrigin: options.apiOrigin,
      ...(previewToken
        ? { preview: { token: previewToken } }
        : { projectKey: options.projectKey }),
      ...(options.onEvent ? { onEvent: options.onEvent } : {}),
      ...(options.navigate ? { navigate: options.navigate } : {}),
      ...(options.prefetch ? { prefetch: options.prefetch } : {}),
      ...(options.allowInFrame ? { allowInFrame: true } : {}),
      ...(options.excludeRoutes?.length
        ? { excludeRoutes: options.excludeRoutes }
        : {}),
    });
  } catch (error) {
    console.error("[mavcue] could not start the runtime", error);
  }

  let launcher: { destroy: () => void; open: () => void; close: () => void } | null = null;

  if (
    runtime &&
    !previewToken &&
    options.projectKey &&
    options.launcher !== false
  ) {
    const config: LauncherConfig =
      typeof options.launcher === "object" ? options.launcher : {};

    try {
      launcher = startLauncher({
        apiOrigin: options.apiOrigin,
        projectKey: options.projectKey,
        startGuide: (flowId) => runtime.start(flowId, { source: "launcher" }),
        onOpenChange: (open) => {
          runtime.setAutoStartEnabled?.(!open);
        },
        ...(options.excludeRoutes?.length
          ? { excludeRoutes: options.excludeRoutes }
          : {}),
        ...(config.position ? { position: config.position } : {}),
        ...(config.label ? { label: config.label } : {}),
        ...(config.title ? { title: config.title } : {}),
        ...(options.onLauncherEvent
          ? { onEvent: options.onLauncherEvent }
          : {}),
      });
    } catch (error) {
      console.error("[mavcue] could not start the help launcher", error);
    }
  }

  const handle: InstallHandle = {
    mode: previewToken ? "preview" : "runtime",
    previewToken,
    start: runtime
      ? (flowId: string) => runtime.start(flowId)
      : unavailableStart(previewToken),
    openLauncher: () => {
      launcher?.open();
    },
    closeLauncher: () => {
      launcher?.close();
    },
    destroy: () => {
      launcher?.destroy();
      launcher = null;
      runtime?.destroy();
      if (active === handle) {
        active = null;
      }
    },
  };

  active = handle;

  return handle;
}
