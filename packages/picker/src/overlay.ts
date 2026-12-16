import type { PickerSelection } from "@onboarding/schemas";
import { buildCandidates, createSelection } from "./capture";
import {
  fetchPickerSession,
  submitPickerSelection,
  type PickerSessionInfo,
} from "./client";

const ROOT_ATTRIBUTE = "data-onboarding-picker-root";
const ACCENT = "#4f46e5";

export type PickerHandle = {
  destroy: () => void;
};

export type StartPickerOptions = {
  dashboardOrigin: string;
  sessionId: string;
  /** Called once a selection has been stored by the dashboard. */
  onSaved?: (result: { projectId: string; stepPosition: number }) => void;
  /** Called when the user closes the overlay, so a resumed session is dropped. */
  onClose?: () => void;
};

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  styles: Partial<CSSStyleDeclaration>,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node.style, styles);
  return node;
}

function isPickerNode(node: Element | null): boolean {
  return Boolean(node?.closest(`[${ROOT_ATTRIBUTE}]`));
}

function targetAt(x: number, y: number): Element | null {
  for (const candidate of document.elementsFromPoint(x, y)) {
    if (isPickerNode(candidate) || candidate === document.documentElement) {
      continue;
    }

    return candidate;
  }

  return null;
}

function describe(element: Element): string {
  const candidates = buildCandidates(element);
  return candidates[0]?.selector ?? "No stable selector";
}

function messageFor(error: unknown, fallback: string): string {
  if (error instanceof TypeError) {
    // A failed CORS check or an unreachable dashboard surfaces as "Failed to
    // fetch"; the wording matters more than the browser's.
    return "Could not reach the dashboard. Check that it is running, then try again.";
  }

  return error instanceof Error ? error.message : fallback;
}

/**
 * Starts the in-app picker. It injects nothing until called, so an app that
 * never launches a picker session is visually unchanged.
 */
export function startPicker(options: StartPickerOptions): PickerHandle {
  const existing = document.querySelector(`[${ROOT_ATTRIBUTE}]`);
  if (existing) {
    existing.remove();
  }

  const root = element("div", {
    position: "fixed",
    inset: "0",
    zIndex: "2147483646",
    cursor: "crosshair",
    background: "transparent",
  });
  root.setAttribute(ROOT_ATTRIBUTE, "session");

  const highlight = element("div", {
    position: "fixed",
    pointerEvents: "none",
    border: `2px solid ${ACCENT}`,
    borderRadius: "6px",
    background: "rgba(79, 70, 229, 0.08)",
    boxShadow: "0 0 0 1px rgba(255, 255, 255, 0.6), 0 8px 24px rgba(15, 23, 42, 0.12)",
    display: "none",
    transition: "all 40ms linear",
  });

  const label = element("div", {
    position: "fixed",
    pointerEvents: "none",
    maxWidth: "420px",
    padding: "4px 8px",
    borderRadius: "6px",
    background: "rgba(15, 23, 42, 0.92)",
    color: "#f8fafc",
    font: "500 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    display: "none",
  });

  const banner = element("div", {
    position: "fixed",
    top: "16px",
    left: "50%",
    transform: "translateX(-50%)",
    zIndex: "2147483647",
    display: "flex",
    alignItems: "center",
    gap: "14px",
    maxWidth: "calc(100vw - 32px)",
    padding: "10px 14px",
    borderRadius: "12px",
    background: "rgba(15, 23, 42, 0.96)",
    color: "#f8fafc",
    font: "500 12px/1.4 ui-sans-serif, system-ui, sans-serif",
    boxShadow: "0 18px 40px rgba(15, 23, 42, 0.35)",
    pointerEvents: "auto",
  });
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-label", "Onboarding element picker");

  const bannerText = element("div", {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    maxWidth: "420px",
  });

  const bannerTitle = element("span", { fontWeight: "600" });
  bannerTitle.textContent = "Loading picker session…";

  const bannerHint = element("span", {
    opacity: "0.72",
    fontSize: "11px",
    fontWeight: "400",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  });
  bannerHint.textContent = "Move to highlight · click to select · Esc cancels";

  bannerText.append(bannerTitle, bannerHint);

  const actions = element("div", { display: "flex", gap: "8px" });

  const cancel = element("button", {
    padding: "5px 10px",
    borderRadius: "7px",
    border: "1px solid rgba(248, 250, 252, 0.22)",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    cursor: "pointer",
  });
  cancel.type = "button";
  cancel.textContent = "Cancel";

  actions.append(cancel);
  banner.append(bannerText, actions);

  const status = element("span", {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
  });
  status.setAttribute("aria-live", "polite");

  root.append(highlight, label, banner, status);
  document.body.append(root);

  let session: PickerSessionInfo | null = null;
  let current: Element | null = null;
  let destroyed = false;
  let busy = false;

  const previewCache = new WeakMap<Element, string>();

  function previewFor(node: Element): string {
    const cached = previewCache.get(node);
    if (cached) return cached;

    const value = describe(node);
    previewCache.set(node, value);
    return value;
  }

  function clearHighlight() {
    highlight.style.display = "none";
    label.style.display = "none";
    current = null;
  }

  function highlightElement(node: Element) {
    if (node === current) return;

    current = node;
    const rect = node.getBoundingClientRect();
    Object.assign(highlight.style, {
      display: "block",
      top: `${rect.top}px`,
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });

    const selector = previewFor(node);
    label.textContent = selector;
    Object.assign(label.style, {
      display: "block",
      top: `${Math.max(4, rect.top - 26)}px`,
      left: `${Math.max(4, Math.min(rect.left, window.innerWidth - label.offsetWidth - 8))}px`,
    });
  }

  function finish(
    kind: "saved" | "error",
    message: string,
    title = kind === "saved" ? "Target saved" : "Could not save target",
  ) {
    bannerHint.textContent = message;
    bannerTitle.textContent = title;
    cancel.textContent = "Close";

    if (kind === "saved" && session) {
      const link = document.createElement("a");
      link.href = `${session.dashboardOrigin}/dashboard/projects/${session.projectId}/tours`;
      link.textContent = "Back to tours ↗";
      Object.assign(link.style, {
        padding: "5px 10px",
        borderRadius: "7px",
        background: "#f8fafc",
        color: "#0f172a",
        textDecoration: "none",
        fontSize: "12px",
        fontWeight: "600",
        whiteSpace: "nowrap",
      });
      actions.append(link);
    }
  }

  async function submit(node: Element) {
    if (busy || !session) return;
    busy = true;
    bannerTitle.textContent = "Saving…";

    let selection: PickerSelection;

    try {
      selection = createSelection(node);
    } catch (error) {
      busy = false;
      finish("error", error instanceof Error ? error.message : "Selection failed.");
      return;
    }

    root.removeEventListener("pointermove", onPointerMove);
    root.removeEventListener("click", onClick);
    clearHighlight();

    try {
      const result = await submitPickerSelection(
        session.dashboardOrigin,
        session.sessionId,
        selection,
      );

      status.textContent = `Saved ${selection.selector}`;
      finish("saved", `${selection.selector} · step ${result.stepPosition + 1}`);
      options.onSaved?.(result);
      // The session is consumed; a close after this must not try to resume it.
      options.onClose?.();
    } catch (error) {
      busy = false;
      finish("error", messageFor(error, "The dashboard rejected the selection."));
    }
  }

  function onPointerMove(event: PointerEvent) {
    if (busy) return;
    const node = targetAt(event.clientX, event.clientY);

    if (!node) {
      clearHighlight();
      return;
    }

    highlightElement(node);
  }

  function onClick(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();

    // The transparent root is the topmost element, so it is the target of any
    // click on the page itself. Only the picker's own chrome (the banner and
    // its buttons) should swallow the click.
    if (event.target !== root && isPickerNode(event.target as Element | null)) {
      return;
    }

    const node = targetAt(event.clientX, event.clientY);
    if (node) {
      void submit(node);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }

  function onViewportChange() {
    clearHighlight();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    root.removeEventListener("pointermove", onPointerMove);
    root.removeEventListener("click", onClick);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("scroll", onViewportChange, true);
    window.removeEventListener("resize", onViewportChange);
    root.remove();
  }

  /** A user-initiated exit. Unmount-driven cleanup must not call `onClose`. */
  function close() {
    if (destroyed) return;
    destroy();
    options.onClose?.();
  }

  cancel.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    close();
  });

  root.addEventListener("pointermove", onPointerMove);
  root.addEventListener("click", onClick);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("scroll", onViewportChange, true);
  window.addEventListener("resize", onViewportChange);

  void fetchPickerSession(options.dashboardOrigin, options.sessionId)
    .then((info) => {
      session = info;
      bannerTitle.textContent = `Picking for ${info.projectName}`;
      bannerHint.textContent = `${info.environmentKind.toLowerCase()} · ${info.flowName} · Esc cancels`;
      status.textContent = "Picker ready";
    })
    .catch((error: unknown) => {
      finish(
        "error",
        messageFor(error, "This picker session is not valid."),
        "Picker session unavailable",
      );
    });

  return { destroy };
}
