import {
  flowRunStateSchema,
  previewFlowResponseSchema,
  publishedFlowsResponseSchema,
  type FlowRunState,
  type FlowStep,
  type PublishedFlowDefinition,
  type RuntimeAnalyticsEvent,
  type SelectorCandidate,
  type StepTarget,
} from "@onboarding/schemas";
import { isRouteExcluded, matchRoute, normalizePath, type RouteExclusion } from "./route";
import { canStartFlow, completeRun, pauseRun, resumeRun } from "./run-state";
import { resolveTarget } from "./selector";

/**
 * Framework-independent runtime SDK.
 *
 * The SDK only reads `location.pathname` and the DOM, so it behaves the same
 * in Next.js, React Router, SvelteKit or a server-rendered page. It never asks
 * the host app for a component tree.
 *
 * Guarantees this milestone implements:
 * - a tour is chosen by route and resumes across full page loads
 * - browser back/forward PAUSES the run; only Resume continues it
 * - tour-initiated navigation (Next on a step that lives on another route)
 *   keeps the run active
 * - a completed or dismissed flow never restarts
 * - a missing target is reported on the page instead of throwing
 * - a step ends on its published rule: Next, a click on the target, a host
 *   event, or reaching a route; rule-based steps never show a Next button
 */

export type RuntimeOptions = {
  /** Public environment key. Not a secret; safe in the browser. */
  projectKey?: string;
  /** Origin of the onboarding dashboard, e.g. https://app.example.com. */
  apiOrigin: string;
  /**
   * Previews the draft behind a short-lived capability instead of the
   * published flows. A preview never reports analytics and uses its own run
   * storage, so it cannot complete a real run or inflate a funnel.
   */
  preview?: { token: string };
  /** Optional diagnostic hook; never receives page content. */
  onEvent?: (event: RuntimeEvent) => void;
  /**
   * Optional client-side navigation hook, for example Next.js `router.push`.
   * When provided, cross-route tour steps navigate without a full page reload.
   * It must update `location.pathname`.
   */
  navigate?: (path: string) => void | Promise<void>;
  /**
   * Optional preload hook for the next cross-route step, for example Next.js
   * `router.prefetch`. Called while the user reads the current step.
   */
  prefetch?: (path: string) => void;
  /**
   * Opt in to running inside an iframe. By default the runtime refuses to
   * start when `window.self !== window.top`, because a same-origin frame
   * shares storage with the top window and must not interfere with a tour
   * already running there. Embedded previews set this explicitly.
   */
  allowInFrame?: boolean;
  /**
   * Routes where the runtime must stay completely inactive: no flow fetch,
   * no automatic or manual start, and no injected UI. Plain strings are
   * glob-matched against the pathname (`"/"`, `"/login"`, `"/blog/**"`); an
   * object uses the full route rule (`exact`, `prefix`, `glob`).
   */
  excludeRoutes?: readonly RouteExclusion[];
};

export type StartSource = "automatic" | "manual" | "launcher";

export type RuntimeEvent = {
  name:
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
  flowId: string;
  stepId?: string;
  route: string;
  /** Present on `flow_started` (and carried by its run's events when known). */
  source?: StartSource;
};

export type StartTourOptions = {
  /**
   * Attribution for the run. Public callers normally omit it (`"manual"`);
   * the in-app help launcher passes `"launcher"`.
   */
  source?: "manual" | "launcher";
};

export type StartTourResult =
  | {
      ok: true;
      flowId: string;
      /** A fresh run created after the guide was completed or dismissed. */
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
  /** Explicit resume, same as the paused pill's button. */
  resume: () => void;
  /**
   * Signals a host-app event. A step whose completion is
   * `event` with the same name completes. Apps that do not keep the handle
   * can dispatch `new CustomEvent("onboarding:event", { detail: { name } })`.
   */
  track: (name: string) => void;
  /**
   * Starts one published guide by id. Resolves after the catalog for this
   * environment has loaded, so callers can show a result instead of guessing.
   * Never interrupts a different active run.
   */
  start: (
    flowId: string,
    startOptions?: StartTourOptions,
  ) => Promise<StartTourResult>;
  /**
   * Internal: the launcher pauses automatic starts while its panel is open so
   * a route change cannot pop a tour behind the help menu.
   */
  setAutoStartEnabled?: (enabled: boolean) => void;
  destroy: () => void;
};

const RUN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const Z_SPOTLIGHT = 2147483000;
const Z_TOOLTIP = 2147483001;
const Z_PILL = 2147483002;
const FALLBACK_CANDIDATE_SCORE = 50;
const EVENT_BATCH_SIZE = 25;
const EVENT_FLUSH_DELAY_MS = 1500;
const EVENT_QUEUE_LIMIT = 200;
const FLOWS_CACHE_TTL_MS = 2 * 60 * 1000;
const MISSING_TARGET_RETRY_MS = 160;
const MISSING_TARGET_WAIT_MS = 5000;
const ONE_SHOT_EVENTS = new Set<RuntimeEvent["name"]>([
  "flow_started",
  "guide_selected",
  "step_viewed",
  "step_completed",
  "step_skipped",
  "target_missing",
  "flow_completed",
  "flow_dismissed",
]);

const STYLE_ID = "mavcue-runtime-styles";
let styleRefs = 0;

/**
 * All runtime visuals live under the `mvc-` prefix and are injected as one
 * scoped stylesheet instead of dozens of inline styles. The rules reset the
 * handful of properties host apps commonly set globally (buttons, headings,
 * box-sizing) so the tour looks the same inside any customer product, and the
 * stylesheet is removed once the last runtime instance is destroyed.
 */
const RUNTIME_CSS = `
.mvc-card{box-sizing:border-box;position:relative;width:352px;max-width:calc(100vw - 24px);padding:18px;border:1px solid rgba(15,15,20,.08);border-radius:18px;background:#fff;color:#111114;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;letter-spacing:normal;text-align:left;box-shadow:0 24px 64px -16px rgba(15,15,20,.36),0 8px 20px -8px rgba(15,15,20,.18),0 1px 2px rgba(15,15,20,.06);animation:mvc-pop .22s cubic-bezier(.16,1,.3,1);-webkit-font-smoothing:antialiased;}
.mvc-card *{box-sizing:border-box;}
.mvc-card:focus{outline:none;}
.mvc-head{display:flex;align-items:flex-start;gap:12px;}
.mvc-head-main{min-width:0;flex:1;}
.mvc-eyebrow{display:flex;flex-wrap:wrap;align-items:center;gap:7px;margin:0 0 12px;font-size:10.5px;font-weight:600;line-height:1;letter-spacing:.075em;text-transform:uppercase;color:#6b6b76;}
.mvc-flow-name{display:inline-block;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#4f46e5;}
.mvc-step-badge{display:inline-flex;align-items:center;padding:4px 8px;border-radius:999px;background:#f3f4f6;color:#4b4b55;font-size:9.5px;letter-spacing:.06em;white-space:nowrap;}
.mvc-preview-badge{display:inline-flex;align-items:center;padding:4px 8px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:9.5px;letter-spacing:.06em;white-space:nowrap;}
.mvc-close{flex:none;display:grid;place-items:center;width:28px;height:28px;margin:-3px -5px 0 0;padding:0;border:1px solid transparent;border-radius:9px;background:transparent;color:#71717a;font:inherit;font-size:18px;line-height:1;cursor:pointer;transition:background .15s ease,color .15s ease;}
.mvc-close:hover{background:#f4f4f5;color:#111114;}
.mvc-close:focus-visible{outline:2px solid #4f46e5;outline-offset:2px;}
.mvc-progress{height:4px;margin:0 0 14px;border-radius:999px;background:#eef0f4;overflow:hidden;}
.mvc-progress-fill{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#444ce7,#6366f1);transition:width .28s cubic-bezier(.16,1,.3,1);}
.mvc-title{margin:0;padding:0;font-family:inherit;font-size:17px;font-weight:650;line-height:1.3;letter-spacing:-.02em;color:#111114;}
.mvc-body{margin:8px 0 0;padding:0;font-family:inherit;font-size:13.5px;line-height:1.6;color:#52525b;white-space:pre-wrap;}
.mvc-callout{display:flex;align-items:flex-start;gap:9px;margin-top:12px;padding:10px 12px;border:1px solid rgba(79,70,229,.16);border-radius:12px;background:#f5f5ff;color:#3730a3;font-size:12px;line-height:1.5;}
.mvc-callout-dot{flex:none;width:7px;height:7px;margin-top:5px;border-radius:999px;background:#4f46e5;box-shadow:0 0 0 4px rgba(79,70,229,.12);}
.mvc-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:16px;}
.mvc-spacer{flex:1;}
.mvc-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;margin:0;min-height:36px;padding:8px 14px;border-radius:10px;font-family:inherit;font-size:12.5px;font-weight:600;line-height:1;letter-spacing:normal;text-transform:none;cursor:pointer;transition:background .15s ease,border-color .15s ease,box-shadow .15s ease,transform .1s ease;}
.mvc-btn:active{transform:translateY(1px);}
.mvc-btn:focus-visible{outline:2px solid #4f46e5;outline-offset:2px;}
.mvc-btn-primary{border:1px solid #4338ca;background:#4f46e5;color:#fff;box-shadow:0 6px 14px -6px rgba(79,70,229,.55);}
.mvc-btn-primary:hover{background:#4338ca;}
.mvc-btn-ghost{border:1px solid rgba(15,15,20,.12);background:#fff;color:#3f3f46;}
.mvc-btn-ghost:hover{background:#f8f8fa;color:#111114;}
.mvc-arrow{position:absolute;display:none;width:12px;height:12px;border:1px solid rgba(15,15,20,.08);background:#fff;}
.mvc-card[data-arrow="top"] .mvc-arrow{display:block;top:-7px;border-right:0;border-bottom:0;transform:rotate(45deg);}
.mvc-card[data-arrow="bottom"] .mvc-arrow{display:block;bottom:-7px;border-right:0;border-bottom:0;transform:rotate(225deg);}
.mvc-card[data-arrow="left"] .mvc-arrow{display:block;left:-7px;border-right:0;border-bottom:0;transform:rotate(-45deg);}
.mvc-card[data-arrow="right"] .mvc-arrow{display:block;right:-7px;border-right:0;border-bottom:0;transform:rotate(135deg);}
.mvc-spotlight{position:fixed;z-index:2147483000;pointer-events:none;border-radius:14px;outline:2px solid rgba(99,102,241,.95);outline-offset:3px;box-shadow:0 0 0 9999px rgba(9,9,11,.5),0 0 0 1px rgba(255,255,255,.3),0 0 34px 6px rgba(79,70,229,.32);transition:left .18s cubic-bezier(.16,1,.3,1),top .18s cubic-bezier(.16,1,.3,1),width .18s cubic-bezier(.16,1,.3,1),height .18s cubic-bezier(.16,1,.3,1),box-shadow .2s ease;}
.mvc-spotlight[data-backdrop="none"]{box-shadow:0 0 0 1px rgba(255,255,255,.3),0 0 30px 6px rgba(79,70,229,.28);}
.mvc-spotlight[data-backdrop="soft"]{box-shadow:0 0 0 9999px rgba(9,9,11,.44),0 0 0 1px rgba(255,255,255,.3),0 0 34px 6px rgba(79,70,229,.32);}
.mvc-spotlight[data-backdrop="strong"]{box-shadow:0 0 0 9999px rgba(9,9,11,.68),0 0 0 1px rgba(255,255,255,.3),0 0 34px 6px rgba(79,70,229,.32);}
.mvc-spotlight::after{content:"";position:absolute;inset:-8px;border-radius:20px;border:2px solid rgba(99,102,241,.5);pointer-events:none;animation:mvc-pulse 2.2s cubic-bezier(.2,.6,.3,1) infinite;}
.mvc-overlay{position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;padding:20px;pointer-events:none;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;}
.mvc-scrim{position:absolute;inset:0;pointer-events:none;transition:background .2s ease;}
.mvc-overlay[data-backdrop="none"] .mvc-scrim{background:transparent;}
.mvc-overlay[data-backdrop="soft"] .mvc-scrim{background:rgba(9,9,11,.32);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);}
.mvc-overlay[data-backdrop="strong"] .mvc-scrim{background:rgba(9,9,11,.58);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);}
.mvc-card-centered{width:min(420px,calc(100vw - 32px));padding:22px;pointer-events:auto;}
.mvc-card-centered .mvc-title{font-size:20px;}
.mvc-missing-message{margin:10px 0 0;padding:0;font-size:12.5px;line-height:1.55;color:#71717a;}
.mvc-pill{position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:2147483002;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 32px);padding:8px 9px 8px 14px;border:1px solid rgba(15,15,20,.1);border-radius:14px;background:#fff;color:#111114;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-size:12.5px;line-height:1.2;box-shadow:0 18px 44px -12px rgba(15,15,20,.35),0 2px 6px rgba(15,15,20,.08);animation:mvc-pop .2s ease-out;}
.mvc-pill-dot{flex:none;width:8px;height:8px;border-radius:999px;background:#f59e0b;box-shadow:0 0 0 4px rgba(245,158,11,.14);}
.mvc-pill-text{font-size:12.5px;font-weight:600;}
@keyframes mvc-pop{from{opacity:0;transform:translateY(8px) scale(.98);}to{opacity:1;transform:none;}}
@keyframes mvc-pulse{0%{opacity:.55;transform:scale(.985);}70%,100%{opacity:0;transform:scale(1.045);}}
@media (prefers-reduced-motion:reduce){
  .mvc-card,.mvc-pill{animation:none;}
  .mvc-spotlight{transition:none;}
  .mvc-spotlight::after{animation:none;opacity:0;}
  .mvc-btn{transition:none;}
  .mvc-progress-fill{transition:none;}
}
`;

function ensureRuntimeStyles() {
  styleRefs += 1;

  if (document.getElementById(STYLE_ID)) {
    return;
  }

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = RUNTIME_CSS;
  document.head.appendChild(style);
}

function releaseRuntimeStyles() {
  styleRefs = Math.max(0, styleRefs - 1);

  if (styleRefs === 0) {
    document.getElementById(STYLE_ID)?.remove();
  }
}

type ActiveRun = {
  flow: PublishedFlowDefinition;
  state: FlowRunState;
  /** Known for runs started in this page load; absent for rehydrated runs. */
  source?: StartSource;
};

type StoredState = FlowRunState;

export function startRuntime(options: RuntimeOptions): RuntimeHandle {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { resume() {}, track() {}, start: async () => ({ ok: false, reason: "not_ready" }), destroy() {} };
  }

  // The app can be rendered inside an iframe (previews, embeds) that shares
  // localStorage with the top window. A second runtime in that frame would
  // read the top window's run and pause it because the frame's path is not
  // the step's route, so only the top window runs the tour.
  try {
    if (!options.allowInFrame && window.self !== window.top) {
      return { resume() {}, track() {}, start: async () => ({ ok: false, reason: "not_ready" }), destroy() {} };
    }
  } catch {
    if (!options.allowInFrame) {
      return { resume() {}, track() {}, start: async () => ({ ok: false, reason: "not_ready" }), destroy() {} };
    }
  }

  const previewToken = options.preview?.token ?? null;

  if (!previewToken && !options.projectKey) {
    console.warn("[onboarding] a project key or preview token is required");
    return { resume() {}, track() {}, start: async () => ({ ok: false, reason: "not_ready" }), destroy() {} };
  }

  const excludeRoutes = options.excludeRoutes ?? [];
  let stylesActive = false;
  let destroyed = false;
  let flows: PublishedFlowDefinition[] = [];
  let active: ActiveRun | null = null;
  let spotlight: HTMLDivElement | null = null;
  let tooltip: HTMLDivElement | null = null;
  let missingCard: HTMLDivElement | null = null;
  let pausedPill: HTMLDivElement | null = null;
  let trackedElement: Element | null = null;
  let watchedPath = normalizePath(window.location.pathname);
  let autoStartEnabled = true;
  let frame = 0;
  let routeFrame = 0;
  let interval = 0;
  let pendingResume = false;
  let pendingNavigation: { stepId: string; expiresAt: number } | null = null;
  let missingRetryTimer = 0;
  let queue: RuntimeAnalyticsEvent[] = [];
  const queuedKeys = new Set<string>();
  let flushTimer = 0;
  let flushing = false;
  let deliveryPaused: "billing" | "usage" | null = null;
  let loadFailed = false;
  let ready: Promise<void> = Promise.resolve();
  let flowsInitialized = false;

  function currentRouteExcluded(): boolean {
    return isRouteExcluded(window.location.pathname, excludeRoutes);
  }

  function activateRuntimeStyles() {
    if (stylesActive) return;

    ensureRuntimeStyles();
    stylesActive = true;
  }

  const runKey = (flowId: string) =>
    previewToken
      ? `onboarding:preview:run:${previewToken}:${flowId}`
      : `onboarding:run:${options.projectKey}:${flowId}`;
  const flowsCacheKey = previewToken
    ? null
    : `onboarding:flows:${options.apiOrigin}:${options.projectKey ?? ""}`;
  const prefetchedRoutes = new Set<string>();

  const visitorId = (() => {
    const key = previewToken
      ? `onboarding:preview:visitor:${previewToken}`
      : `onboarding:visitor:${options.projectKey}`;
    const existing = readRaw(key);

    if (existing && existing.length >= 8) {
      return existing;
    }

    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `visitor-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    writeRaw(key, id);
    return id;
  })();

  function emit(event: Omit<RuntimeEvent, "route">) {
    // A preview is an authoring surface, not traffic. Reporting events from it
    // would mix rehearsal into the funnel.
    if (!previewToken) {
      queueEvent(event.name, event.stepId);
    }

    try {
      options.onEvent?.({ ...event, route: normalizePath(window.location.pathname) });
    } catch {
      // A host callback must never break the tour.
    }
  }

  function queueEvent(name: RuntimeEvent["name"], stepId?: string) {
    if (!active) return;

    const { flow, state } = active;
    const eventKey = ONE_SHOT_EVENTS.has(name)
      ? `${state.runId}:${name}:${stepId ?? ""}`
      : `${state.runId}:${name}:${randomId()}`;

    if (queuedKeys.has(eventKey)) return;

    const source = active.source ?? state.startSource;

    queuedKeys.add(eventKey);
    queue.push({
      eventKey,
      name,
      runId: state.runId,
      flowId: flow.flowId,
      flowVersion: flow.version,
      stepId,
      anonymousId: state.userId,
      route: normalizePath(window.location.pathname),
      ...(source ? { source } : {}),
      occurredAt: new Date().toISOString(),
    });

    while (queue.length > EVENT_QUEUE_LIMIT) {
      const dropped = queue.shift();
      if (dropped) queuedKeys.delete(dropped.eventKey);
    }

    scheduleFlush();
  }

  function scheduleFlush(delay = EVENT_FLUSH_DELAY_MS) {
    if (flushTimer || destroyed) return;

    flushTimer = window.setTimeout(() => {
      flushTimer = 0;
      void flushQueue(false);
    }, delay);
  }

  async function flushQueue(useBeacon: boolean) {
    if (previewToken || flushing || queue.length === 0) return;

    const batch = queue.slice(0, EVENT_BATCH_SIZE);
    const body = JSON.stringify({
      projectKey: options.projectKey ?? "",
      events: batch,
    });
    const endpoint = new URL(
      `/api/sdk/events?key=${encodeURIComponent(options.projectKey ?? "")}`,
      options.apiOrigin,
    ).toString();
    const removeBatch = () => {
      const keys = new Set(batch.map((event) => event.eventKey));
      queue = queue.filter((event) => !keys.has(event.eventKey));
      for (const key of keys) queuedKeys.delete(key);
    };

    if (
      useBeacon &&
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function"
    ) {
      try {
        // `text/plain` keeps the beacon a simple request: the browser will not
        // preflight it while the page is being hidden. The body is still JSON
        // and the server does not inspect the content type.
        const sent = navigator.sendBeacon(
          endpoint,
          new Blob([body], { type: "text/plain;charset=UTF-8" }),
        );

        if (sent) {
          removeBatch();
          return;
        }
      } catch {
        // Fall through to fetch.
      }
    }

    flushing = true;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        credentials: "omit",
        keepalive: true,
      });

      // 4xx means the batch will never be accepted; keep retrying only for
      // network failures, 429 and server errors.
      if (
        response.ok ||
        (response.status >= 400 &&
          response.status < 500 &&
          response.status !== 429)
      ) {
        removeBatch();
      }
    } catch {
      // Kept for the next flush.
    } finally {
      flushing = false;
      if (queue.length > 0) {
        scheduleFlush(EVENT_FLUSH_DELAY_MS);
      }
    }
  }

  function flushOnHide() {
    while (queue.length > 0) {
      const remaining = queue.length;
      void flushQueue(true);
      if (queue.length >= remaining) break;
    }
  }

  function readState(flowId: string): StoredState | null {
    const raw = readRaw(runKey(flowId));

    if (!raw) {
      return null;
    }

    try {
      const parsed = flowRunStateSchema.safeParse(JSON.parse(raw));

      if (!parsed.success) {
        removeRaw(runKey(flowId));
        return null;
      }

      if (
        parsed.data.origin !== window.location.origin ||
        Date.parse(parsed.data.expiresAt) <= Date.now()
      ) {
        removeRaw(runKey(flowId));
        return null;
      }

      return parsed.data;
    } catch {
      removeRaw(runKey(flowId));
      return null;
    }
  }

  function saveState(state: FlowRunState) {
    writeRaw(runKey(state.flowId), JSON.stringify(state));
  }

  function stepIndex(flow: PublishedFlowDefinition, state: FlowRunState): number {
    const index = flow.steps.findIndex((step) => step.id === state.stepId);

    if (index !== -1) {
      return index;
    }

    // The stored step is gone, which means the flow was re-published while the
    // run was stored. Continue at the first step this run has not completed
    // instead of replaying the tour from the top.
    const next = flow.steps.findIndex(
      (step) => !state.completedStepIds.includes(step.id),
    );

    return next === -1 ? Math.max(flow.steps.length - 1, 0) : next;
  }

  function stepRouteMatches(step: FlowStep): boolean {
    return step.target
      ? matchRoute(window.location.pathname, step.target.route)
      : false;
  }

  /**
   * Route completion is a *destination*, so it is evaluated before the
   * step's own route: arriving there is the goal, not a pause.
   */
  function completionRouteMatches(step: FlowStep): boolean {
    const route = step.completion.route;

    if (step.completion.type !== "route_reached" || !route) {
      return false;
    }

    return matchRoute(window.location.pathname, {
      pattern: route,
      match: step.target?.route.match ?? "exact",
    });
  }

  function completionHint(step: FlowStep): string {
    switch (step.completion.type) {
      case "target_click":
        return "Click the highlighted element to continue.";
      case "event":
        return `Waiting for the app event "${step.completion.eventName ?? ""}"…`;
      case "route_reached":
        return `Continue to ${step.completion.route ?? ""} to finish this step.`;
      default:
        return "";
    }
  }

  /**
   * One place decides what a step offers. A step that completes on a click,
   * an app event or a route deliberately has no Next button: a control that
   * bypasses the rule would make the analytics lie.
   */
  function appendStepActions(actions: HTMLElement, step: FlowStep) {
    const index = active ? stepIndex(active.flow, active.state) : 0;
    const total = active?.flow.steps.length ?? 1;

    if (index > 0) {
      const back = actionButton(
        step.presentation.secondaryActionLabel ?? "Back",
        "ghost",
      );
      back.addEventListener("click", goBack);
      actions.appendChild(back);
    }

    if (step.completion.type === "button") {
      const spacer = document.createElement("span");
      spacer.className = "mvc-spacer";
      actions.appendChild(spacer);

      const label =
        step.presentation.primaryActionLabel ??
        (index >= total - 1 ? "Finish" : "Next");
      const next = actionButton(label, "primary");
      next.addEventListener("click", () => advance(true));
      actions.appendChild(next);
    }
  }

  function trackHostEvent(name: string) {
    if (!active || destroyed) return;

    const step = active.flow.steps[stepIndex(active.flow, active.state)];

    if (!step || step.completion.type !== "event") return;
    if (step.completion.eventName !== name) return;

    advance(true);
  }

  function onHostEvent(event: Event) {
    const detail = (event as CustomEvent<{ name?: unknown }>).detail;

    if (detail && typeof detail.name === "string") {
      trackHostEvent(detail.name);
    }
  }

  function onDocumentClick(event: MouseEvent) {
    if (!active || destroyed || !trackedElement) return;

    const step = active.flow.steps[stepIndex(active.flow, active.state)];

    if (!step || step.completion.type !== "target_click") return;

    const node = event.target;

    if (!(node instanceof Node)) return;

    if (trackedElement === node || trackedElement.contains(node)) {
      advance(true);
    }
  }

  function candidatesFor(target: StepTarget): SelectorCandidate[] {
    if (target.candidates.length > 0) {
      return [...target.candidates];
    }

    return [
      {
        selector: target.selector,
        strategy: "semantic",
        score: FALLBACK_CANDIDATE_SCORE,
        unique: true,
      },
    ];
  }

  function clearStepUi() {
    spotlight?.remove();
    tooltip?.remove();
    missingCard?.remove();
    spotlight = null;
    tooltip = null;
    missingCard = null;
    trackedElement = null;
  }

  function clearPill() {
    pausedPill?.remove();
    pausedPill = null;
  }

  function clearMissingRetry() {
    if (missingRetryTimer) {
      window.clearTimeout(missingRetryTimer);
      missingRetryTimer = 0;
    }
  }

  function clearAll() {
    clearMissingRetry();
    clearStepUi();
    clearPill();
  }

  function prefetchStepRoute(step: FlowStep | undefined) {
    const pattern = step?.target?.route.pattern;

    if (
      !step ||
      !pattern ||
      !pattern.startsWith("/") ||
      pattern.includes("*") ||
      pattern.includes(":") ||
      prefetchedRoutes.has(pattern) ||
      stepRouteMatches(step)
    ) {
      return;
    }

    prefetchedRoutes.add(pattern);

    try {
      options.prefetch?.(pattern);
    } catch {
      // Prefetching is an optimisation; navigation still works without it.
    }
  }

  function waitForStepTarget(step: FlowStep) {
    if (!step.target) return;

    const deadline = Date.now() + MISSING_TARGET_WAIT_MS;
    const target = step.target;
    const stepId = step.id;

    clearMissingRetry();

    const attempt = () => {
      if (destroyed || !active) return;

      const current =
        active.flow.steps[stepIndex(active.flow, active.state)];

      if (!current || current.id !== stepId || !stepRouteMatches(current)) {
        missingRetryTimer = 0;
        return;
      }

      const result = resolveTarget(document, candidatesFor(target));

      if (result && result.element instanceof Element) {
        missingRetryTimer = 0;
        renderStep();
        return;
      }

      if (Date.now() < deadline) {
        missingRetryTimer = window.setTimeout(
          attempt,
          MISSING_TARGET_RETRY_MS,
        );
        return;
      }

      missingRetryTimer = 0;

      // Only surface the "element is missing" card once the wait has really
      // run out. Until then the page may simply still be rendering the step's
      // route, and flashing a centered card before the anchored tooltip would
      // read as an error followed by a jump across the screen.
      if (active) {
        emit({ name: "target_missing", flowId: active.flow.flowId, stepId });
        renderMissing(step);
      }
    };

    missingRetryTimer = window.setTimeout(attempt, MISSING_TARGET_RETRY_MS);
  }

  function readCachedFlows(): PublishedFlowDefinition[] | null {
    if (!flowsCacheKey) return null;

    const raw = readSessionRaw(flowsCacheKey);

    if (!raw) return null;

    try {
      const cached = JSON.parse(raw) as {
        cachedAt?: unknown;
        response?: unknown;
      };

      if (
        typeof cached.cachedAt !== "number" ||
        Date.now() - cached.cachedAt > FLOWS_CACHE_TTL_MS
      ) {
        removeSessionRaw(flowsCacheKey);
        return null;
      }

      const parsed = publishedFlowsResponseSchema.safeParse(cached.response);

      if (
        !parsed.success ||
        parsed.data.projectKey !== options.projectKey
      ) {
        removeSessionRaw(flowsCacheKey);
        return null;
      }

      return parsed.data.flows;
    } catch {
      removeSessionRaw(flowsCacheKey);
      return null;
    }
  }

  function cacheFlows(response: unknown) {
    if (!flowsCacheKey) return;

    try {
      writeSessionRaw(
        flowsCacheKey,
        JSON.stringify({ cachedAt: Date.now(), response }),
      );
    } catch {
      // Storage can be full or blocked; the network response is enough.
    }
  }

  function createState(
    flow: PublishedFlowDefinition,
    startSource: StartSource,
    now = Date.now(),
  ): FlowRunState {
    const iso = new Date(now).toISOString();
    const first = flow.steps[0];

    return flowRunStateSchema.parse({
      runId:
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `run-${Math.random().toString(36).slice(2)}`,
      flowId: flow.flowId,
      flowVersion: flow.version,
      userId: visitorId,
      origin: window.location.origin,
      stepId: first?.id ?? "step-1",
      completedStepIds: [],
      status: "active",
      startSource,
      startedAt: iso,
      updatedAt: iso,
      lastRoute: normalizePath(window.location.pathname),
      expiresAt: new Date(now + RUN_TTL_MS).toISOString(),
    });
  }

  function findExistingRun(): ActiveRun | null {
    let candidate: ActiveRun | null = null;

    for (const flow of flows) {
      const state = readState(flow.flowId);

      if (!state || state.status === "completed" || !canStartFlow(state)) {
        continue;
      }

      if (
        !candidate ||
        Date.parse(state.updatedAt) > Date.parse(candidate.state.updatedAt)
      ) {
        candidate = { flow, state };
      }
    }

    return candidate;
  }

  function eligibleFlowForRoute(): PublishedFlowDefinition | null {
    for (const flow of flows) {
      const state = readState(flow.flowId);

      if (state && !canStartFlow(state)) {
        // Completed or dismissed: never auto-start again.
        continue;
      }

      const first = flow.steps[0];

      if (first?.target && stepRouteMatches(first)) {
        return flow;
      }
    }

    return null;
  }

  function evaluate() {
    if (destroyed || currentRouteExcluded()) return;

    activateRuntimeStyles();

    if (active && active.state.status === "completed") {
      active = null;
    }

    if (pendingResume) {
      pendingResume = false;
      void resumeActive();
      return;
    }

    if (active) {
      if (active.state.status === "paused") {
        clearStepUi();
        renderPausedPill();
        return;
      }

      const step = active.flow.steps[stepIndex(active.flow, active.state)];

      if (step && completionRouteMatches(step)) {
        advance(true);
        return;
      }

      if (step && stepRouteMatches(step)) {
        renderStep();
      } else {
        active.state = pauseRun(active.state, "browser_history");
        saveState(active.state);
        emit({ name: "flow_paused", flowId: active.flow.flowId });
        clearStepUi();
        renderPausedPill();
      }

      return;
    }

    const existing = findExistingRun();

    if (existing) {
      active = existing;

      if (existing.state.status === "active") {
        const step = existing.flow.steps[stepIndex(existing.flow, existing.state)];

        if (step && stepRouteMatches(step)) {
          renderStep();
          return;
        }

        // The stored step belongs to another route. That is what a browser
        // back or a restored tab looks like after a full page load, so pause
        // instead of drawing the step on the wrong page.
        active.state = pauseRun(active.state, "browser_history");
        saveState(active.state);
        emit({ name: "flow_paused", flowId: active.flow.flowId });
      }

      renderPausedPill();
      return;
    }

    if (!autoStartEnabled) {
      return;
    }

    const flow = eligibleFlowForRoute();

    if (!flow) {
      return;
    }

    const state = createState(flow, "automatic");
    saveState(state);
    active = { flow, state, source: "automatic" };
    emit({ name: "flow_started", flowId: flow.flowId, source: "automatic" });
    renderStep();
  }

  function renderStep() {
    if (!active || destroyed || currentRouteExcluded()) return;

    activateRuntimeStyles();

    const index = stepIndex(active.flow, active.state);
    const step = active.flow.steps[index];

    if (!step) {
      finish(false);
      return;
    }

    clearMissingRetry();
    clearStepUi();
    clearPill();

    // Warm the next route while the user is still reading this step so a
    // cross-route Next feels immediate instead of loading from scratch.
    prefetchStepRoute(active.flow.steps[index + 1]);

    if (step.type === "spotlight_tooltip" && step.target) {
      const result = resolveTarget(document, candidatesFor(step.target));

      if (!result || !(result.element instanceof Element)) {
        // A client-side route can commit before the page has rendered the
        // step's target (streamed HTML, client data, hydration). Wait quietly
        // for it instead of drawing the centered fallback, so the step opens
        // directly beside the element it points at.
        waitForStepTarget(step);
        return;
      }

      trackedElement = result.element;
      const rect = result.element.getBoundingClientRect();
      spotlight = document.createElement("div");
      spotlight.className = "mvc-spotlight";
      spotlight.dataset.backdrop = step.presentation.backdrop ?? "soft";
      spotlight.setAttribute("aria-hidden", "true");
      spotlight.style.zIndex = String(Z_SPOTLIGHT);
      placeSpotlight(rect);
      document.body.appendChild(spotlight);
      tooltip = renderTooltip(step, rect);
      emit({ name: "step_viewed", flowId: active.flow.flowId, stepId: step.id });
      return;
    }

    missingCard = renderCenteredCard(step);
    missingCard.dataset.state = "welcome";

    const actions = missingCard.querySelector("[data-runtime-actions]");

    if (actions) {
      appendStepActions(actions as HTMLElement, step);
    }
  }

  function placeSpotlight(rect: DOMRect) {
    if (!spotlight) return;

    spotlight.style.left = `${rect.left - 6}px`;
    spotlight.style.top = `${rect.top - 6}px`;
    spotlight.style.width = `${Math.max(rect.width + 12, 4)}px`;
    spotlight.style.height = `${Math.max(rect.height + 12, 4)}px`;
  }

  function renderTooltip(step: FlowStep, rect: DOMRect): HTMLDivElement {
    const card = buildCard(step);
    card.classList.add("mvc-tooltip");
    card.setAttribute("aria-modal", "false");
    card.style.position = "fixed";
    card.style.zIndex = String(Z_TOOLTIP);
    card.style.pointerEvents = "auto";
    document.body.appendChild(card);
    positionTooltip(card, step, rect);
    focusCard(card);

    return card;
  }

  function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), Math.max(min, max));
  }

  function hideArrow(card: HTMLElement) {
    delete card.dataset.arrow;

    for (const arrow of card.querySelectorAll<HTMLElement>(".mvc-arrow")) {
      arrow.style.left = "";
      arrow.style.top = "";
    }
  }

  function positionTooltip(card: HTMLElement, step: FlowStep, rect: DOMRect) {
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    const margin = 12;
    const gap = 16;

    let top = rect.bottom + gap;
    let left = rect.left;

    if (step.placement === "top") {
      top = rect.top - height - gap;
    } else if (step.placement === "center") {
      top = (window.innerHeight - height) / 2;
      left = (window.innerWidth - width) / 2;
    } else if (step.placement === "left") {
      left = rect.left - width - gap;
      top = rect.top;
    } else if (step.placement === "right") {
      left = rect.right + gap;
      top = rect.top;
    } else if (step.placement === "auto") {
      // Prefer below, then above. Tall targets (a full form, a table) leave no
      // vertical room on smaller viewports, so fall back to the side with
      // space instead of clamping the card over the very element it explains.
      const sideTop = clamp(
        rect.top,
        margin,
        window.innerHeight - height - margin,
      );
      const below = { left: rect.left, top: rect.bottom + gap };
      const above = { left: rect.left, top: rect.top - height - gap };
      const candidates = [
        below,
        above,
        { left: rect.right + gap, top: sideTop },
        { left: rect.left - width - gap, top: sideTop },
      ];
      const fits = (candidate: { left: number; top: number }) =>
        candidate.left >= margin &&
        candidate.top >= margin &&
        candidate.left + width <= window.innerWidth - margin &&
        candidate.top + height <= window.innerHeight - margin;
      const chosen =
        candidates.find(fits) ??
        (window.innerHeight - margin - rect.bottom >= rect.top - margin
          ? below
          : above);

      left = chosen.left;
      top = chosen.top;
    }

    left = Math.min(Math.max(left, margin), window.innerWidth - width - margin);
    top = Math.min(Math.max(top, margin), window.innerHeight - height - margin);

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;

    const arrow = card.querySelector<HTMLElement>(".mvc-arrow");

    if (!arrow || !step.presentation.showArrow || step.placement === "center") {
      hideArrow(card);
      return;
    }

    let side: "top" | "bottom" | "left" | "right" | null = null;

    if (step.placement === "top") {
      side = "bottom";
    } else if (step.placement === "bottom") {
      side = "top";
    } else if (step.placement === "left") {
      side = "right";
    } else if (step.placement === "right") {
      side = "left";
    } else if (step.placement === "auto") {
      if (top >= rect.bottom - 4) {
        side = "top";
      } else if (top + height <= rect.top + 4) {
        side = "bottom";
      } else if (left >= rect.right - 4) {
        side = "left";
      } else if (left + width <= rect.left + 4) {
        side = "right";
      }
    }

    if (!side) {
      hideArrow(card);
      return;
    }

    const arrowSize = 12;
    arrow.style.left = "";
    arrow.style.top = "";

    if (side === "top" || side === "bottom") {
      const targetCenterX = rect.left + rect.width / 2;
      arrow.style.left = `${clamp(targetCenterX - left, 24, width - 24) - arrowSize / 2}px`;
    } else {
      const targetCenterY = rect.top + rect.height / 2;
      arrow.style.top = `${clamp(targetCenterY - top, 24, height - 24) - arrowSize / 2}px`;
    }

    card.dataset.arrow = side;
  }

  function focusCard(card: HTMLElement) {
    window.requestAnimationFrame(() => {
      if (card.isConnected) {
        card.focus({ preventScroll: true });
      }
    });
  }

  function renderMissing(step: FlowStep) {
    if (!active) return;

    clearStepUi();
    const card = renderCenteredCard(
      step,
      "We couldn't find this element on this page. It may have changed since the step was recorded.",
    );
    card.dataset.state = "missing";

    const actions = card.querySelector("[data-runtime-actions]");

    if (actions) {
      const skip = actionButton("Skip step", "primary");
      skip.addEventListener("click", () => {
        emit({
          name: "step_skipped",
          flowId: active?.flow.flowId ?? "",
          stepId: step.id,
        });
        advance(false);
      });

      const close = actionButton("Close tour", "ghost");
      close.addEventListener("click", () => finish(true));

      actions.appendChild(skip);
      actions.appendChild(close);
    }

    missingCard = card;
  }

  function renderCenteredCard(step: FlowStep, message?: string): HTMLDivElement {
    const wrapper = document.createElement("div");
    wrapper.className = "mvc-overlay";
    wrapper.dataset.backdrop = step.presentation.backdrop ?? "soft";

    const scrim = document.createElement("div");
    scrim.className = "mvc-scrim";
    scrim.setAttribute("aria-hidden", "true");
    wrapper.appendChild(scrim);

    const card = buildCard(step, false, "centered");

    if (message) {
      const copy = document.createElement("p");
      copy.className = "mvc-missing-message";
      copy.textContent = message;
      card.appendChild(copy);
    }

    const actions = document.createElement("div");
    actions.className = "mvc-actions";
    actions.dataset.runtimeActions = "";
    card.appendChild(actions);

    wrapper.appendChild(card);
    document.body.appendChild(wrapper);
    focusCard(card);
    return wrapper;
  }

  function buildCard(
    step: FlowStep,
    withActions = true,
    variant: "tooltip" | "centered" = "tooltip",
  ): HTMLDivElement {
    const card = document.createElement("div");
    card.className =
      variant === "centered" ? "mvc-card mvc-card-centered" : "mvc-card";
    card.setAttribute("role", "dialog");
    card.setAttribute(
      "aria-modal",
      variant === "centered" ? "true" : "false",
    );
    card.tabIndex = -1;

    const titleId = `mvc-title-${randomId()}`;
    card.setAttribute("aria-labelledby", titleId);

    const arrow = document.createElement("span");
    arrow.className = "mvc-arrow";
    arrow.setAttribute("aria-hidden", "true");
    card.appendChild(arrow);

    const header = document.createElement("div");
    header.className = "mvc-head";

    const heading = document.createElement("div");
    heading.className = "mvc-head-main";

    const eyebrow = document.createElement("div");
    eyebrow.className = "mvc-eyebrow";

    if (active) {
      const flowName = document.createElement("span");
      flowName.className = "mvc-flow-name";
      flowName.textContent = active.flow.name;
      eyebrow.appendChild(flowName);

      if (step.presentation.showProgress) {
        const total = active.flow.steps.length;
        const current = stepIndex(active.flow, active.state) + 1;
        const badge = document.createElement("span");
        badge.className = "mvc-step-badge";
        badge.textContent = `Step ${current} of ${total}`;
        eyebrow.appendChild(badge);
      }
    }

    if (previewToken) {
      const previewBadge = document.createElement("span");
      previewBadge.className = "mvc-preview-badge";
      previewBadge.textContent = "Preview";
      eyebrow.appendChild(previewBadge);
    }

    if (eyebrow.childElementCount > 0) {
      heading.appendChild(eyebrow);
    }

    const title = document.createElement("h2");
    title.className = "mvc-title";
    title.id = titleId;
    title.textContent = step.title ?? active?.flow.name ?? "Onboarding";
    heading.appendChild(title);
    header.appendChild(heading);

    if (step.presentation.dismissible !== false) {
      const close = document.createElement("button");
      close.type = "button";
      close.className = "mvc-close";
      close.setAttribute("aria-label", "Close tour");
      close.textContent = "×";
      close.addEventListener("click", () => finish(true));
      header.appendChild(close);
    }

    card.appendChild(header);

    if (step.presentation.showProgress && active) {
      const total = Math.max(active.flow.steps.length, 1);
      const current = stepIndex(active.flow, active.state) + 1;
      const progress = document.createElement("div");
      progress.className = "mvc-progress";
      progress.setAttribute("aria-hidden", "true");

      const fill = document.createElement("span");
      fill.className = "mvc-progress-fill";
      fill.style.width = `${Math.min(100, Math.round((current / total) * 100))}%`;
      progress.appendChild(fill);
      card.appendChild(progress);
    }

    if (step.body) {
      const body = document.createElement("p");
      body.className = "mvc-body";
      body.textContent = step.body;
      card.appendChild(body);
    }

    if (step.completion.type !== "button") {
      const callout = document.createElement("div");
      callout.className = "mvc-callout";
      callout.dataset.runtimeCompletion = step.completion.type;

      const dot = document.createElement("span");
      dot.className = "mvc-callout-dot";
      dot.setAttribute("aria-hidden", "true");
      callout.appendChild(dot);

      const hint = document.createElement("span");
      hint.textContent = completionHint(step);
      callout.appendChild(hint);
      card.appendChild(callout);
    }

    if (withActions) {
      const actions = document.createElement("div");
      actions.className = "mvc-actions";
      actions.dataset.runtimeActions = "";
      appendStepActions(actions, step);
      card.appendChild(actions);
    }

    return card;
  }

  function actionButton(label: string, kind: "primary" | "ghost"): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `mvc-btn mvc-btn-${kind}`;
    button.textContent = label;
    return button;
  }

  function renderPausedPill() {
    if (!active || pausedPill || destroyed || currentRouteExcluded()) return;

    if (!active.flow.steps[stepIndex(active.flow, active.state)]) return;

    activateRuntimeStyles();

    const pill = document.createElement("div");
    pill.className = "mvc-pill";
    pill.setAttribute("role", "status");
    pill.style.zIndex = String(Z_PILL);

    const dot = document.createElement("span");
    dot.className = "mvc-pill-dot";
    dot.setAttribute("aria-hidden", "true");
    pill.appendChild(dot);

    const text = document.createElement("span");
    text.className = "mvc-pill-text";
    text.textContent = "Tour paused";
    pill.appendChild(text);

    const button = actionButton("Resume", "primary");
    button.addEventListener("click", resumeActive);
    pill.appendChild(button);

    document.body.appendChild(pill);
    pausedPill = pill;
  }

  function navigablePattern(pattern: string | undefined): pattern is string {
    return Boolean(
      pattern &&
        pattern.startsWith("/") &&
        !pattern.includes("*") &&
        !pattern.includes(":"),
    );
  }

  function navigateToStep(step: FlowStep): boolean {
    const pattern = step.target?.route.pattern;

    if (!navigablePattern(pattern)) {
      return false;
    }

    pendingNavigation = {
      stepId: step.id,
      expiresAt: Date.now() + 5000,
    };
    clearMissingRetry();
    clearStepUi();
    clearPill();

    if (options.navigate) {
      try {
        const result = options.navigate(pattern);

        if (result && typeof (result as Promise<void>).then === "function") {
          void Promise.resolve(result).catch(() => {
            window.location.assign(pattern);
          });
        }

        return true;
      } catch {
        // Fall through to a regular navigation so the tour still advances.
      }
    }

    window.location.assign(pattern);
    return true;
  }

  function resumeActive() {
    if (destroyed || currentRouteExcluded()) return;

    if (!active) {
      active = findExistingRun();
    }

    if (!active) return;

    const step = active.flow.steps[stepIndex(active.flow, active.state)];

    if (!step) {
      finish(false);
      return;
    }

    if (!stepRouteMatches(step)) {
      // Tour-initiated navigation: mark the run active before leaving so the
      // next page load continues this same step instead of pausing again.
      active.state = resumeRun(
        active.state,
        normalizePath(window.location.pathname),
      );
      saveState(active.state);

      if (navigateToStep(step)) {
        return;
      }

      renderPausedPill();
      return;
    }

    active.state = resumeRun(
      active.state,
      normalizePath(window.location.pathname),
    );
    saveState(active.state);
    emit({ name: "flow_resumed", flowId: active.flow.flowId, stepId: step.id });
    clearPill();
    renderStep();
  }

  function advance(markCompleted: boolean) {
    if (!active) return;

    const index = stepIndex(active.flow, active.state);
    const step = active.flow.steps[index];

    if (!step) {
      finish(false);
      return;
    }

    if (markCompleted && !active.state.completedStepIds.includes(step.id)) {
      active.state = {
        ...active.state,
        completedStepIds: [...active.state.completedStepIds, step.id],
        updatedAt: new Date().toISOString(),
      };
      emit({ name: "step_completed", flowId: active.flow.flowId, stepId: step.id });
    }

    const next = active.flow.steps[index + 1];

    if (!next) {
      finish(false);
      return;
    }

    active.state = {
      ...active.state,
      stepId: next.id,
      lastRoute: normalizePath(window.location.pathname),
      updatedAt: new Date().toISOString(),
    };
    saveState(active.state);

    if (next.target && !stepRouteMatches(next)) {
      if (navigateToStep(next)) {
        return;
      }

      clearStepUi();
      missingCard = renderCenteredCard(
        next,
        "The next step lives on another page. Open that page to continue the tour.",
      );
      return;
    }

    renderStep();
  }

  function goBack() {
    if (!active) return;

    const index = stepIndex(active.flow, active.state);

    if (index <= 0) return;

    const previous = active.flow.steps[index - 1];

    if (!previous) return;

    active.state = {
      ...active.state,
      stepId: previous.id,
      lastRoute: normalizePath(window.location.pathname),
      updatedAt: new Date().toISOString(),
    };
    saveState(active.state);

    if (previous.target && !stepRouteMatches(previous)) {
      if (navigateToStep(previous)) {
        return;
      }
    }

    renderStep();
  }

  function finish(dismissed: boolean) {
    if (!active) return;

    const flowId = active.flow.flowId;
    const stepId = active.state.stepId;
    active.state = completeRun(active.state);
    saveState(active.state);
    emit({
      name: dismissed ? "flow_dismissed" : "flow_completed",
      flowId,
      stepId,
    });
    active = null;
    clearAll();
  }

  function onScrollOrResize() {
    if (!active || !spotlight || !trackedElement || frame) return;

    frame = window.requestAnimationFrame(() => {
      frame = 0;

      if (!spotlight || !active) return;

      if (!trackedElement || !trackedElement.isConnected) {
        const step = active.flow.steps[stepIndex(active.flow, active.state)];

        if (step) {
          // The host page re-rendered or hydrated and replaced the node. Wait
          // for the target to come back rather than dropping a centered error
          // card on top of the page.
          clearStepUi();
          waitForStepTarget(step);
        }

        return;
      }

      const rect = trackedElement.getBoundingClientRect();
      placeSpotlight(rect);

      if (tooltip && active) {
        const step = active.flow.steps[stepIndex(active.flow, active.state)];

        if (step) {
          positionTooltip(tooltip, step, rect);
        }
      }
    });
  }

  function onPageHide() {
    flushOnHide();
  }

  function onVisibilityChange() {
    if (document.visibilityState === "hidden") {
      flushOnHide();
    }
  }

  function onDocumentKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape" || !active || destroyed) return;

    const step = active.flow.steps[stepIndex(active.flow, active.state)];

    if (step && step.presentation.dismissible !== false) {
      finish(true);
    }
  }

  function onPopState() {
    if (!active || active.state.status !== "active") {
      schedulePathCheck();
      return;
    }

    active.state = pauseRun(
      active.state,
      "browser_history",
      new Date().toISOString(),
    );
    saveState(active.state);
    emit({ name: "flow_paused", flowId: active.flow.flowId });
    clearStepUi();
    renderPausedPill();
  }

  function schedulePathCheck() {
    if (routeFrame || destroyed) return;

    routeFrame = window.requestAnimationFrame(() => {
      routeFrame = 0;
      watchPath();
    });
  }

  function watchPath() {
    const current = normalizePath(window.location.pathname);

    if (current === watchedPath) return;

    watchedPath = current;

    if (isRouteExcluded(current, excludeRoutes)) {
      pendingNavigation = null;

      if (active && active.state.status === "active") {
        active.state = pauseRun(
          active.state,
          "browser_history",
          new Date().toISOString(),
        );
        saveState(active.state);
        emit({ name: "flow_paused", flowId: active.flow.flowId });
      }

      clearMissingRetry();
      clearStepUi();
      clearPill();
      return;
    }

    if (!flowsInitialized) {
      void initializeFlows();
      return;
    }

    if (active && active.state.status === "active") {
      const step = active.flow.steps[stepIndex(active.flow, active.state)];
      const tourNavigation =
        pendingNavigation !== null &&
        pendingNavigation.stepId === step?.id &&
        pendingNavigation.expiresAt > Date.now();
      pendingNavigation = null;

      // A client-side navigation performed by the tour itself (via the
      // `navigate` option) keeps the run active on the step's new route.
      if (tourNavigation && step && stepRouteMatches(step)) {
        clearPill();
        renderStep();
        return;
      }

      // Reaching the completion path is the step's goal, even when it is a
      // client-side navigation the tour did not initiate.
      if (step && completionRouteMatches(step)) {
        advance(true);
        return;
      }

      // Any other route change (Next.js link, client router, back/forward on
      // an SPA) pauses instead of skipping or replaying.
      active.state = pauseRun(
        active.state,
        "browser_history",
        new Date().toISOString(),
      );
      saveState(active.state);
      emit({ name: "flow_paused", flowId: active.flow.flowId });
      clearStepUi();
      renderPausedPill();
      return;
    }

    if (!active || active.state.status === "paused") {
      evaluate();
    }
  }

  function initializeFlows(): Promise<void> {
    if (flowsInitialized) return ready;
    if (currentRouteExcluded()) return Promise.resolve();

    flowsInitialized = true;
    const cachedFlows = readCachedFlows();

    if (cachedFlows) {
      // A full page load between tour routes should not wait on the network for
      // the same published flows we just fetched in this tab. Render from the
      // session cache immediately, then refresh it in the background.
      flows = cachedFlows;
      evaluate();
      ready = load().then(() => {
        if (!destroyed && !active && !currentRouteExcluded()) {
          evaluate();
        }
      });
      void ready;
    } else {
      ready = load().then(() => {
        if (!destroyed && !currentRouteExcluded()) {
          evaluate();
        }
      });
    }

    return ready;
  }

  async function load() {
    if (previewToken) {
      const endpoint = new URL("/api/sdk/preview", options.apiOrigin);
      endpoint.searchParams.set("token", previewToken);

      try {
        const response = await fetch(endpoint, { credentials: "omit" });

        if (!response.ok) {
          console.warn(
            `[onboarding] preview returned ${response.status}; no flow shown`,
          );
          return;
        }

        const parsed = previewFlowResponseSchema.safeParse(
          await response.json(),
        );

        if (!parsed.success) {
          console.warn("[onboarding] ignoring an invalid preview response");
          return;
        }

        flows = [parsed.data.flow];
      } catch (error) {
        console.warn("[onboarding] could not load the preview", error);
      }

      return;
    }

    const endpoint = new URL("/api/sdk/flows", options.apiOrigin);
    endpoint.searchParams.set("key", options.projectKey ?? "");

    try {
      const response = await fetch(endpoint, {
        credentials: "omit",
      });

      if (!response.ok) {
        loadFailed = true;
        console.warn(
          `[onboarding] delivery returned ${response.status}; no flows shown`,
        );
        return;
      }

      const parsed = publishedFlowsResponseSchema.safeParse(
        await response.json(),
      );

      if (!parsed.success) {
        loadFailed = true;
        console.warn("[onboarding] ignoring an invalid delivery response");
        return;
      }

      loadFailed = false;
      deliveryPaused = parsed.data.paused ?? null;

      if (parsed.data.paused === "billing") {
        console.warn(
          "[onboarding] delivery is paused: this workspace has no active plan",
        );
      } else if (parsed.data.paused === "usage") {
        console.warn(
          "[onboarding] delivery is paused: this month's active-user limit is reached",
        );
      }

      flows = parsed.data.flows;
      cacheFlows(parsed.data);
    } catch (error) {
      loadFailed = true;
      console.warn("[onboarding] could not load flows", error);
    }
  }

  /**
   * Explicit, user-initiated start of one published guide. The guide must be
   * part of the flows this environment delivered, so a forged id from another
   * project or an unpublished draft resolves to `not_found`. An active or
   * stored run for another guide is never interrupted; a completed/dismissed
   * guide is replayed as a fresh run with its own `runId`.
   */
  async function startTour(
    flowId: string,
    startOptions?: StartTourOptions,
  ): Promise<StartTourResult> {
    if (destroyed) {
      return { ok: false, reason: "destroyed" };
    }

    if (currentRouteExcluded()) {
      return { ok: false, reason: "excluded_route" };
    }

    if (previewToken) {
      return { ok: false, reason: "preview_mode" };
    }

    if (!flowId) {
      return { ok: false, reason: "not_found" };
    }

    await ready;

    if (destroyed) {
      return { ok: false, reason: "destroyed" };
    }

    let flow = flows.find((item) => item.flowId === flowId);

    if (!flow) {
      // The launcher may have opened after the runtime loaded, so refresh once
      // before treating the id as missing. This also picks up a fresh publish.
      await load();

      if (destroyed) {
        return { ok: false, reason: "destroyed" };
      }

      flow = flows.find((item) => item.flowId === flowId);
    }

    if (!flow) {
      if (deliveryPaused) {
        return { ok: false, reason: "unavailable" };
      }

      if (loadFailed && flows.length === 0) {
        return { ok: false, reason: "not_ready" };
      }

      return { ok: false, reason: "not_found" };
    }

    if (flow.schemaVersion !== 1 || flow.steps.length === 0) {
      return { ok: false, reason: "incompatible" };
    }

    const source: "manual" | "launcher" = startOptions?.source ?? "manual";

    if (active && active.state.status !== "completed") {
      if (active.flow.flowId !== flow.flowId) {
        return {
          ok: false,
          reason: "busy",
          activeFlowId: active.flow.flowId,
        };
      }

      if (active.state.status === "paused") {
        resumeActive();
        return {
          ok: true,
          flowId: flow.flowId,
          replayed: false,
          resumed: true,
          alreadyRunning: false,
        };
      }

      return {
        ok: true,
        flowId: flow.flowId,
        replayed: false,
        resumed: false,
        alreadyRunning: true,
      };
    }

    const existing = findExistingRun();

    if (existing) {
      if (existing.flow.flowId !== flow.flowId) {
        return {
          ok: false,
          reason: "busy",
          activeFlowId: existing.flow.flowId,
        };
      }

      active = existing;
      active.source = source;
      resumeActive();
      return {
        ok: true,
        flowId: flow.flowId,
        replayed: false,
        resumed: true,
        alreadyRunning: false,
      };
    }

    const first = flow.steps[0];

    if (first?.target && !stepRouteMatches(first) && !navigablePattern(first.target.route.pattern)) {
      // A dynamic pattern cannot be navigated to reliably, so do not pretend
      // the guide started on the wrong page.
      return { ok: false, reason: "wrong_route" };
    }

    const stored = readState(flow.flowId);
    const replayed =
      stored?.completedAt != null || stored?.status === "completed";
    const state = createState(flow, source);

    saveState(state);
    active = { flow, state, source };

    if (source === "launcher") {
      emit({ name: "guide_selected", flowId: flow.flowId, source });
    }

    emit({ name: "flow_started", flowId: flow.flowId, source });

    if (first?.target && !stepRouteMatches(first)) {
      navigateToStep(first);
      return {
        ok: true,
        flowId: flow.flowId,
        replayed,
        resumed: false,
        alreadyRunning: false,
      };
    }

    renderStep();
    return {
      ok: true,
      flowId: flow.flowId,
      replayed,
      resumed: false,
      alreadyRunning: false,
    };
  }

  window.addEventListener("scroll", onScrollOrResize, true);
  window.addEventListener("resize", onScrollOrResize);
  window.addEventListener("popstate", onPopState);
  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("onboarding:event", onHostEvent);
  document.addEventListener("visibilitychange", onVisibilityChange);
  document.addEventListener("click", onDocumentClick, true);
  document.addEventListener("keydown", onDocumentKeyDown);

  // Route changes in SPAs commit DOM before/with the pathname update, so watch
  // mutations plus the Navigation API for an immediate response. The interval
  // remains as a fallback for routers that update history without mutating DOM.
  const pathObserver = new MutationObserver(schedulePathCheck);
  pathObserver.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  const navigation = (
    window as unknown as { navigation?: EventTarget }
  ).navigation;
  navigation?.addEventListener("currententrychange", schedulePathCheck);
  interval = window.setInterval(watchPath, 500);

  void initializeFlows();

  return {
    start(flowId, startOptions) {
      return startTour(flowId, startOptions);
    },
    resume() {
      if (!flows.length) {
        pendingResume = true;
        return;
      }

      resumeActive();
    },
    track(name) {
      trackHostEvent(name);
    },
    setAutoStartEnabled(enabled: boolean) {
      autoStartEnabled = enabled;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      active = null;
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("onboarding:event", onHostEvent);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("click", onDocumentClick, true);
      document.removeEventListener("keydown", onDocumentKeyDown);
      pathObserver.disconnect();
      navigation?.removeEventListener("currententrychange", schedulePathCheck);
      if (routeFrame) window.cancelAnimationFrame(routeFrame);
      routeFrame = 0;
      window.clearInterval(interval);

      if (flushTimer) {
        window.clearTimeout(flushTimer);
        flushTimer = 0;
      }

      flushOnHide();

      if (frame) {
        window.cancelAnimationFrame(frame);
      }

      clearAll();
      clearMissingRetry();
      if (stylesActive) {
        releaseRuntimeStyles();
        stylesActive = false;
      }
    },
  };
}

function randomId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode or blocked storage: the tour still works for this page.
  }
}

function removeRaw(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing to clean up.
  }
}

function readSessionRaw(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSessionRaw(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Storage can be blocked; the tour still works without the cache.
  }
}

function removeSessionRaw(key: string) {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Nothing to clean up.
  }
}
