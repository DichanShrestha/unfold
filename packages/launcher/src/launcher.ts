import {
  isRouteExcluded,
  normalizePath,
  type RouteExclusion,
} from "@onboarding/runtime";
import type { GuideSummary } from "@onboarding/schemas";
import type { StartTourResult } from "@onboarding/runtime";
import { fetchGuideCatalog, type GuideCatalogState } from "./catalog";
import { reportLauncherOpened } from "./analytics";
import { suggestGuidesForRoute } from "./suggestions";
import { LAUNCHER_CSS } from "./styles";

/**
 * In-app help launcher. A small floating Help button and a popover listing the
 * guides published for this environment. It never renders tours itself: a
 * selection calls `startGuide`, which is wired to the runtime's manual start.
 *
 * Everything is inert until the customer enables it through `install()`.
 */

export type LauncherPosition =
  | "bottom-right"
  | "bottom-left"
  | "top-right"
  | "top-left";

export type LauncherEvent =
  | { name: "launcher_opened"; route: string }
  | {
      name: "guide_selected";
      flowId: string;
      route: string;
      suggested: boolean;
      stepCount: number;
    };

export type LauncherConfig = {
  position?: LauncherPosition;
  /** Button text. Default `"Help"`. */
  label?: string;
  /** Panel heading. Default `"What would you like help with?"`. */
  title?: string;
};

export type LauncherOptions = LauncherConfig & {
  apiOrigin: string;
  projectKey: string;
  /**
   * Starts the selected guide through the runtime. The launcher gets out of
   * the way first, then only reports an error if the runtime refuses.
   */
  startGuide: (
    flowId: string,
    context: { suggested: boolean },
  ) => Promise<StartTourResult>;
  onEvent?: (event: LauncherEvent) => void;
  /**
   * Routes where the launcher is not mounted and its catalog is not fetched.
   * Matches the runtime's `excludeRoutes` semantics.
   */
  excludeRoutes?: readonly RouteExclusion[];
  /**
   * Called when the panel opens or closes. The SDK uses it to pause automatic
   * tour starts while the help menu is open.
   */
  onOpenChange?: (open: boolean) => void;
};

export type LauncherHandle = {
  open: () => void;
  close: () => void;
  toggle: () => void;
  /** Re-fetches the catalog and re-renders suggestions for the current route. */
  refresh: () => void;
  isOpen: () => boolean;
  destroy: () => void;
};

const STYLE_ID = "mavcue-launcher-styles";
const CATALOG_FRESH_MS = 2 * 60 * 1000;
const POSITIONS = new Set<LauncherPosition>([
  "bottom-right",
  "bottom-left",
  "top-right",
  "top-left",
]);

let styleRefs = 0;

function ensureLauncherStyles() {
  styleRefs += 1;

  if (document.getElementById(STYLE_ID)) {
    return;
  }

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = LAUNCHER_CSS;
  document.head.appendChild(style);
}

function releaseLauncherStyles() {
  styleRefs = Math.max(0, styleRefs - 1);

  if (styleRefs === 0) {
    document.getElementById(STYLE_ID)?.remove();
  }
}

function segment(): string {
  return Math.random().toString(36).slice(2, 9);
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  if (text !== undefined) {
    node.textContent = text;
  }

  return node;
}

function currentRoute(): string {
  return normalizePath(window.location.pathname);
}

function stepsLabel(count: number): string {
  return `${count} step${count === 1 ? "" : "s"}`;
}

function startFailureMessage(
  result: Extract<StartTourResult, { ok: false }>,
): string {
  switch (result.reason) {
    case "busy":
      return "Finish the guide that's already open before starting another.";
    case "wrong_route":
      return "This guide starts on another page that can't be opened from here.";
    case "preview_mode":
      return "Guides can't be started from a preview.";
    case "excluded_route":
      return "Guides aren't available on this page.";
    case "not_ready":
      return "Guides are still loading. Try again in a moment.";
    case "destroyed":
      return "Guides aren't available on this page.";
    case "not_found":
    case "unavailable":
    case "incompatible":
    default:
      return "This guide isn't available right now.";
  }
}

let activeLauncher: LauncherHandle | null = null;

export function startLauncher(options: LauncherOptions): LauncherHandle {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return {
      open() {},
      close() {},
      toggle() {},
      refresh() {},
      isOpen: () => false,
      destroy() {},
    };
  }

  // One launcher per page, like the runtime and picker: a Strict Mode remount
  // or a second install must not stack two floating buttons.
  activeLauncher?.destroy();

  if (!document.body) {
    return {
      open() {},
      close() {},
      toggle() {},
      refresh() {},
      isOpen: () => false,
      destroy() {},
    };
  }

  const excludeRoutes = options.excludeRoutes ?? [];

  const position: LauncherPosition =
    options.position && POSITIONS.has(options.position)
      ? options.position
      : "bottom-right";
  const label = options.label?.trim() || "Help";
  const title = options.title?.trim() || "What would you like help with?";

  let destroyed = false;
  let open = false;
  let guides: GuideSummary[] = [];
  let catalogStatus: "idle" | "loading" | "ready" | "error" = "idle";
  let catalogError = "";
  let paused: "billing" | "usage" | null = null;
  let fetchedAt = 0;
  let startingFlowId: string | null = null;
  let startError: string | null = null;
  let watchedPath = currentRoute();
  let routeInterval = 0;
  let mounted = false;
  let stylesHeld = false;
  let loadController: AbortController | null = null;

  const panelId = `mvl-panel-${segment()}`;
  const titleId = `mvl-title-${segment()}`;

  const root = element("div", "mvl-root");
  root.dataset.position = position;

  const panel = element("div", "mvl-panel");
  panel.id = panelId;
  panel.hidden = true;
  panel.tabIndex = -1;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  panel.setAttribute("aria-labelledby", titleId);

  const head = element("div", "mvl-head");
  const headCopy = element("div", "mvl-head-copy");
  headCopy.appendChild(element("p", "mvl-eyebrow", "Help"));
  const titleNode = element("h2", "mvl-title", title);
  titleNode.id = titleId;
  headCopy.appendChild(titleNode);
  head.appendChild(headCopy);

  const closeButton = element("button", "mvl-close", "×");
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Close help");
  head.appendChild(closeButton);
  panel.appendChild(head);

  const body = element("div", "mvl-body");
  panel.appendChild(body);

  const footer = element(
    "div",
    "mvl-footer",
    "Guides open right here in this app.",
  );
  panel.appendChild(footer);

  const trigger = element("button", "mvl-trigger");
  trigger.type = "button";
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", panelId);
  trigger.setAttribute("aria-label", label);

  const triggerIcon = element("span", "mvl-trigger-icon", "?");
  triggerIcon.setAttribute("aria-hidden", "true");
  trigger.appendChild(triggerIcon);
  trigger.appendChild(element("span", "mvl-trigger-label", label));

  root.appendChild(panel);
  root.appendChild(trigger);

  const announcement = element("div", "mvl-sr-only");
  announcement.setAttribute("role", "status");
  announcement.setAttribute("aria-live", "polite");
  root.appendChild(announcement);

  const pathObserver = new MutationObserver(onRouteMaybeChanged);
  const navigation = (
    window as unknown as { navigation?: EventTarget }
  ).navigation;

  function routeAllowed(): boolean {
    return !isRouteExcluded(currentRoute(), excludeRoutes);
  }

  function mountLauncher() {
    if (destroyed || mounted || !routeAllowed() || !document.body) return;

    ensureLauncherStyles();
    stylesHeld = true;
    document.body.appendChild(root);
    mounted = true;
  }

  function unmountLauncher() {
    if (open) {
      closePanel(false);
    }

    if (mounted) {
      root.remove();
      mounted = false;
    }

    if (stylesHeld) {
      releaseLauncherStyles();
      stylesHeld = false;
    }

    loadController?.abort();
    loadController = null;
  }

  function announce(message: string) {
    announcement.textContent = "";
    window.setTimeout(() => {
      if (!destroyed) {
        announcement.textContent = message;
      }
    }, 20);
  }

  function safeEvent(event: LauncherEvent) {
    try {
      options.onEvent?.(event);
    } catch {
      // A host callback must never break the launcher.
    }
  }

  function notifyOpenChange(next: boolean) {
    try {
      options.onOpenChange?.(next);
    } catch {
      // A host callback must never break the launcher.
    }
  }

  function guideMeta(guide: GuideSummary): string {
    return `${stepsLabel(guide.stepCount)} · ~${guide.estimatedMinutes} min`;
  }

  function renderSection(
    heading: string,
    items: GuideSummary[],
    suggested: boolean,
  ): HTMLElement {
    const section = element("section", "mvl-section");
    const titleNode = element("h3", "mvl-section-title", heading);
    section.appendChild(titleNode);

    const list = element("ul", "mvl-list");
    list.setAttribute("aria-label", heading);

    for (const guide of items) {
      const item = element("li", "mvl-list-item");
      const button = element("button", "mvl-guide");
      button.type = "button";
      button.dataset.flowId = guide.flowId;
      button.setAttribute(
        "aria-label",
        `${guide.title}. ${guideMeta(guide)}.${guide.description ? ` ${guide.description}` : ""}`,
      );

      const isStarting = startingFlowId === guide.flowId;
      if (startingFlowId !== null) {
        button.disabled = true;
      }

      const copy = element("span", "mvl-guide-copy");
      copy.appendChild(element("span", "mvl-guide-title", guide.title));

      if (guide.description) {
        copy.appendChild(element("span", "mvl-guide-desc", guide.description));
      }

      copy.appendChild(
        element(
          "span",
          "mvl-guide-meta",
          isStarting ? "Starting…" : guideMeta(guide),
        ),
      );
      button.appendChild(copy);

      const arrow = element("span", "mvl-guide-arrow", "→");
      arrow.setAttribute("aria-hidden", "true");
      button.appendChild(arrow);

      button.addEventListener("click", () => {
        void selectGuide(guide, suggested);
      });

      item.appendChild(button);
      list.appendChild(item);
    }

    section.appendChild(list);
    return section;
  }

  function renderBody() {
    const focusWasInBody = body.contains(document.activeElement);
    body.textContent = "";
    body.setAttribute("aria-busy", catalogStatus === "loading" ? "true" : "false");

    if (catalogStatus === "loading" && guides.length === 0) {
      const loading = element("div", "mvl-loading");
      loading.appendChild(element("span", "mvl-sr-only", "Loading guides"));
      for (let index = 0; index < 3; index += 1) {
        loading.appendChild(element("span", "mvl-skeleton"));
      }
      body.appendChild(loading);
    } else if (catalogStatus === "error" && guides.length === 0) {
      const error = element("div", "mvl-error");
      error.appendChild(
        element("span", undefined, catalogError || "Could not load guides."),
      );
      const retry = element("button", "mvl-retry", "Retry");
      retry.type = "button";
      retry.addEventListener("click", () => {
        void refreshCatalog();
      });
      error.appendChild(retry);
      body.appendChild(error);
    } else if (paused) {
      body.appendChild(
        element(
          "p",
          "mvl-empty",
          paused === "usage"
            ? "This workspace has reached its guide limit for the month. Check back next month."
            : "Guides aren't available for this workspace right now.",
        ),
      );
    } else if (guides.length === 0) {
      body.appendChild(
        element("p", "mvl-empty", "No guides have been published yet."),
      );
    } else {
      if (catalogStatus === "error") {
        const error = element("div", "mvl-error");
        error.appendChild(
          element(
            "span",
            undefined,
            catalogError || "Could not refresh guides.",
          ),
        );
        const retry = element("button", "mvl-retry", "Retry");
        retry.type = "button";
        retry.addEventListener("click", () => {
          void refreshCatalog();
        });
        error.appendChild(retry);
        body.appendChild(error);
      }

      if (startError) {
        const startStatus = element("div", "mvl-error");
        startStatus.setAttribute("role", "alert");
        startStatus.appendChild(element("span", undefined, startError));
        body.appendChild(startStatus);
      }

      const suggestions = suggestGuidesForRoute(guides, currentRoute());

      if (suggestions.suggested.length > 0) {
        body.appendChild(
          renderSection(
            "Suggested for this page",
            suggestions.suggested,
            true,
          ),
        );
      } else {
        body.appendChild(
          element(
            "p",
            "mvl-note",
            "No guides match this page. Browse all guides below.",
          ),
        );
      }

      if (suggestions.others.length > 0) {
        body.appendChild(
          renderSection(
            suggestions.suggested.length > 0 ? "More guides" : "All guides",
            suggestions.others,
            false,
          ),
        );
      }
    }

    if (focusWasInBody && !destroyed) {
      panel.focus({ preventScroll: true });
    }
  }

  async function selectGuide(guide: GuideSummary, suggested: boolean) {
    if (destroyed || startingFlowId !== null || !open) {
      return;
    }

    startingFlowId = guide.flowId;
    startError = null;

    const route = currentRoute();
    safeEvent({
      name: "guide_selected",
      flowId: guide.flowId,
      route,
      suggested,
      stepCount: guide.stepCount,
    });

    // Get the launcher out of the way before the tour renders so the panel
    // never sits on top of the first step.
    closePanel(false);

    let result: StartTourResult;

    try {
      result = await options.startGuide(guide.flowId, { suggested });
    } catch {
      result = { ok: false, reason: "unavailable" };
    }

    if (destroyed) {
      return;
    }

    startingFlowId = null;

    if (result.ok) {
      startError = null;
      return;
    }

    startError = startFailureMessage(result);
    showPanel(false);
    announce(startError);
  }

  function onRouteMaybeChanged() {
    if (destroyed) {
      return;
    }

    const route = currentRoute();
    const allowed = !isRouteExcluded(route, excludeRoutes);

    if (allowed && !mounted) {
      mountLauncher();
    } else if (!allowed && (mounted || stylesHeld)) {
      unmountLauncher();
    }

    if (!open) {
      watchedPath = route;
      return;
    }

    if (route === watchedPath) {
      return;
    }

    watchedPath = route;
    renderBody();
  }

  function startRouteWatch() {
    if (routeInterval) {
      return;
    }

    routeInterval = window.setInterval(onRouteMaybeChanged, 400);
    pathObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    navigation?.addEventListener("currententrychange", onRouteMaybeChanged);
    window.addEventListener("popstate", onRouteMaybeChanged);
  }

  function stopRouteWatch() {
    if (routeInterval) {
      window.clearInterval(routeInterval);
      routeInterval = 0;
    }

    pathObserver.disconnect();
    navigation?.removeEventListener("currententrychange", onRouteMaybeChanged);
    window.removeEventListener("popstate", onRouteMaybeChanged);
  }

  async function refreshCatalog(force = true) {
    if (destroyed || !routeAllowed()) {
      return;
    }

    const fresh =
      catalogStatus === "ready" && Date.now() - fetchedAt < CATALOG_FRESH_MS;

    if (!force && fresh) {
      return;
    }

    loadController?.abort();
    const controller = new AbortController();
    loadController = controller;

    if (guides.length === 0) {
      catalogStatus = "loading";
      catalogError = "";
      renderBody();
      announce("Loading guides");
    }

    let state: GuideCatalogState;

    try {
      state = await fetchGuideCatalog({
        apiOrigin: options.apiOrigin,
        projectKey: options.projectKey,
        signal: controller.signal,
      });
    } catch {
      return;
    }

    if (destroyed || controller.signal.aborted || loadController !== controller) {
      return;
    }

    loadController = null;

    if (state.status === "ready") {
      guides = state.guides;
      paused = state.paused;
      fetchedAt = Date.now();
      catalogStatus = "ready";
      catalogError = "";
    } else {
      catalogError = state.message;
      catalogStatus = "error";
    }

    renderBody();

    if (open) {
      announce(
        catalogStatus === "error"
          ? catalogError || "Could not load guides."
          : paused
            ? paused === "usage"
              ? "This workspace has reached its guide limit for the month."
              : "Guides aren't available right now."
            : guides.length === 0
              ? "No guides have been published yet."
              : `${guides.length} guide${guides.length === 1 ? "" : "s"} available`,
      );
    }
  }

  function focusPanel() {
    window.requestAnimationFrame(() => {
      if (!destroyed && open) {
        panel.focus({ preventScroll: true });
      }
    });
  }

  function showPanel(countAsOpen: boolean) {
    if (destroyed || open || !mounted || !routeAllowed()) {
      return;
    }

    open = true;
    watchedPath = currentRoute();
    panel.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    notifyOpenChange(true);
    renderBody();
    focusPanel();

    if (countAsOpen) {
      safeEvent({ name: "launcher_opened", route: watchedPath });
      reportLauncherOpened({
        apiOrigin: options.apiOrigin,
        projectKey: options.projectKey,
        route: watchedPath,
      });
    }

    void refreshCatalog(false);
  }

  function closePanel(returnFocus = true) {
    if (!open) {
      return;
    }

    open = false;
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    notifyOpenChange(false);

    if (returnFocus && !destroyed && mounted) {
      trigger.focus({ preventScroll: true });
    }
  }

  function onTriggerClick() {
    if (startingFlowId !== null) {
      return;
    }

    if (open) {
      closePanel();
    } else {
      showPanel(true);
    }
  }

  function onCloseClick() {
    if (startingFlowId === null) {
      closePanel();
    }
  }

  function focusableInPanel(): HTMLElement[] {
    return Array.from(
      panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((node) => node.offsetParent !== null || node === document.activeElement);
  }

  function onDocumentKeyDown(event: KeyboardEvent) {
    if (!open) {
      return;
    }

    if (event.key === "Escape") {
      // Close the launcher before a tour's own Escape handler can dismiss an
      // active step underneath it.
      event.stopPropagation();
      closePanel();
      return;
    }

    if (event.key === "Tab") {
      const focusable = focusableInPanel();

      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const activeNode = document.activeElement;

      if (
        event.shiftKey &&
        (activeNode === first || activeNode === panel)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && activeNode === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }

    if (
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      !startingFlowId
    ) {
      const guideButtons = Array.from(
        panel.querySelectorAll<HTMLButtonElement>(".mvl-guide:not([disabled])"),
      );

      if (guideButtons.length === 0) {
        return;
      }

      const currentIndex = guideButtons.indexOf(
        document.activeElement as HTMLButtonElement,
      );
      const delta = event.key === "ArrowDown" ? 1 : -1;
      const nextIndex =
        currentIndex === -1
          ? 0
          : (currentIndex + delta + guideButtons.length) % guideButtons.length;

      event.preventDefault();
      guideButtons[nextIndex]?.focus();
    }
  }

  function onDocumentPointerDown(event: PointerEvent) {
    if (!open) {
      return;
    }

    const target = event.target;
    if (target instanceof Node && !root.contains(target)) {
      closePanel(false);
    }
  }

  function onWindowPopState() {
    onRouteMaybeChanged();
  }

  trigger.addEventListener("click", onTriggerClick);
  closeButton.addEventListener("click", onCloseClick);
  document.addEventListener("keydown", onDocumentKeyDown, true);
  document.addEventListener("pointerdown", onDocumentPointerDown, true);
  window.addEventListener("popstate", onWindowPopState);
  startRouteWatch();
  if (routeAllowed()) {
    mountLauncher();
  }

  const handle: LauncherHandle = {
    open: () => {
      if (startingFlowId === null) {
        showPanel(true);
      }
    },
    close: () => closePanel(),
    toggle: () => {
      if (startingFlowId !== null) {
        return;
      }

      if (open) {
        closePanel();
      } else {
        showPanel(true);
      }
    },
    refresh: () => {
      void refreshCatalog(true);
    },
    isOpen: () => open,
    destroy() {
      if (destroyed) {
        return;
      }

      destroyed = true;
      closePanel(false);
      stopRouteWatch();
      loadController?.abort();
      loadController = null;
      trigger.removeEventListener("click", onTriggerClick);
      closeButton.removeEventListener("click", onCloseClick);
      document.removeEventListener("keydown", onDocumentKeyDown, true);
      document.removeEventListener("pointerdown", onDocumentPointerDown, true);
      window.removeEventListener("popstate", onWindowPopState);
      if (mounted) {
        root.remove();
        mounted = false;
      }
      if (stylesHeld) {
        releaseLauncherStyles();
        stylesHeld = false;
      }

      if (activeLauncher === handle) {
        activeLauncher = null;
      }
    },
  };

  activeLauncher = handle;
  return handle;
}
