import type { PickerSelection } from "@onboarding/schemas";
import { buildCandidates, createSelection } from "./capture";
import {
  fetchPickerSession,
  submitPickerSelection,
  type PickerSessionInfo,
} from "./client";

const ROOT_ATTRIBUTE = "data-onboarding-picker-root";
const ACCENT = "#444ce7";
const PAPER = "#fafafa";
const FONT_SANS =
  'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

export type PickerHandle = {
  destroy: () => void;
};

export type StartPickerOptions = {
  dashboardOrigin: string;
  sessionId: string;
  /** Called after each selection has been stored by the dashboard. */
  onSaved?: (result: { projectId: string; stepPosition: number }) => void;
  /** Called when the user explicitly closes the overlay. */
  onClose?: () => void;
};

type Mode = "pick" | "interact";

type SavedSelection = {
  selector: string;
  stepPosition: number;
};

type ButtonVariant = "primary" | "secondary";

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  styles: Partial<CSSStyleDeclaration>,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node.style, styles);
  return node;
}

function styledButton(
  label: string,
  variant: ButtonVariant = "secondary",
): HTMLButtonElement {
  const node = document.createElement("button");
  node.type = "button";
  node.textContent = label;
  Object.assign(node.style, {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "5px",
    padding: "5px 9px",
    borderRadius: "7px",
    border:
      variant === "primary"
        ? `1px solid ${ACCENT}`
        : "1px solid rgba(250, 250, 250, 0.18)",
    background:
      variant === "primary" ? ACCENT : "rgba(250, 250, 250, 0.08)",
    color: PAPER,
    font: `600 11px/1.4 ${FONT_SANS}`,
    cursor: "pointer",
    whiteSpace: "nowrap",
    transition:
      "background 120ms ease, border-color 120ms ease, opacity 120ms ease",
  });
  return node;
}

function setButtonDisabled(button: HTMLButtonElement, disabled: boolean): void {
  button.disabled = disabled;
  button.style.opacity = disabled ? "0.42" : "1";
  button.style.cursor = disabled ? "not-allowed" : "pointer";
}

function isPickerNode(node: Element | null): boolean {
  return Boolean(node?.closest(`[${ROOT_ATTRIBUTE}]`));
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function targetAt(x: number, y: number): Element | null {
  for (const candidate of document.elementsFromPoint(x, y)) {
    if (
      isPickerNode(candidate) ||
      candidate === document.documentElement ||
      candidate === document.body
    ) {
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

function summarizeElement(element: Element): string {
  const tag = element.tagName.toLowerCase();
  const id = element.id ? `#${element.id}` : "";
  const label =
    element.getAttribute("aria-label")?.trim() ||
    element.textContent?.replace(/\s+/g, " ").trim() ||
    "";

  return `${tag}${id}${label ? ` · ${label.slice(0, 70)}` : ""}`;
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
    fontFamily: FONT_SANS,
    color: PAPER,
  });
  root.setAttribute(ROOT_ATTRIBUTE, "session");

  const highlight = element("div", {
    position: "fixed",
    pointerEvents: "none",
    border: `2px solid ${ACCENT}`,
    borderRadius: "6px",
    background: "rgba(68, 76, 231, 0.08)",
    boxShadow:
      "0 0 0 1px rgba(255, 255, 255, 0.6), 0 8px 24px rgba(15, 15, 15, 0.12)",
    display: "none",
    transition: "all 40ms linear",
  });

  const label = element("div", {
    position: "fixed",
    pointerEvents: "none",
    maxWidth: "420px",
    padding: "4px 8px",
    borderRadius: "6px",
    background: "rgba(15, 15, 15, 0.92)",
    color: PAPER,
    font: `500 11px/1.5 ${FONT_MONO}`,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    display: "none",
  });

  const toolbar = element("div", {
    position: "fixed",
    top: "14px",
    left: "50%",
    transform: "translateX(-50%)",
    zIndex: "2147483647",
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    width: "max-content",
    maxWidth: "calc(100vw - 24px)",
    padding: "8px 10px",
    borderRadius: "14px",
    background: "rgba(15, 15, 15, 0.96)",
    border: "1px solid rgba(250, 250, 250, 0.12)",
    color: PAPER,
    font: `500 12px/1.4 ${FONT_SANS}`,
    boxShadow: "0 20px 50px rgba(15, 15, 15, 0.38)",
    boxSizing: "border-box",
    pointerEvents: "auto",
  });
  toolbar.setAttribute("role", "dialog");
  toolbar.setAttribute("aria-label", "Mavcue element picker");

  const bannerText = element("div", {
    display: "flex",
    flexDirection: "column",
    gap: "1px",
    minWidth: "0",
    maxWidth: "290px",
  });

  const bannerTitle = element("span", {
    fontWeight: "600",
    fontSize: "12px",
    letterSpacing: "-0.01em",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  });
  bannerTitle.textContent = "Loading picker session…";

  const bannerHint = element("span", {
    opacity: "0.68",
    fontSize: "11px",
    fontWeight: "400",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  });
  bannerHint.textContent = "Starting picker…";

  bannerText.append(bannerTitle, bannerHint);

  const modeGroup = element("div", {
    display: "inline-flex",
    alignItems: "center",
    gap: "2px",
    padding: "2px",
    borderRadius: "9px",
    background: "rgba(250, 250, 250, 0.08)",
    border: "1px solid rgba(250, 250, 250, 0.1)",
  });

  const pickModeButton = document.createElement("button");
  pickModeButton.type = "button";
  pickModeButton.textContent = "Pick";
  pickModeButton.title = "Pick an element in the app";
  Object.assign(pickModeButton.style, {
    padding: "4px 8px",
    borderRadius: "7px",
    border: "none",
    font: `600 11px/1.4 ${FONT_SANS}`,
    cursor: "pointer",
  });

  const interactModeButton = document.createElement("button");
  interactModeButton.type = "button";
  interactModeButton.textContent = "Interact";
  interactModeButton.title = "Use your app normally, then switch back to Pick";
  Object.assign(interactModeButton.style, {
    padding: "4px 8px",
    borderRadius: "7px",
    border: "none",
    font: `600 11px/1.4 ${FONT_SANS}`,
    cursor: "pointer",
  });

  modeGroup.append(pickModeButton, interactModeButton);

  const routeForm = document.createElement("form");
  routeForm.setAttribute("aria-label", "Go to app route");
  Object.assign(routeForm.style, {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    margin: "0",
  });

  const routeInput = document.createElement("input");
  routeInput.type = "text";
  routeInput.value = window.location.pathname || "/";
  routeInput.placeholder = "/path";
  routeInput.spellcheck = false;
  routeInput.autocomplete = "off";
  routeInput.setAttribute("aria-label", "App route path");
  Object.assign(routeInput.style, {
    width: "108px",
    padding: "5px 8px",
    borderRadius: "7px",
    border: "1px solid rgba(250, 250, 250, 0.18)",
    background: "rgba(250, 250, 250, 0.06)",
    color: "inherit",
    font: `500 11px/1.4 ${FONT_MONO}`,
    outline: "none",
    boxSizing: "border-box",
  });

  const goButton = styledButton("Go");
  goButton.type = "submit";
  goButton.title = "Open this route in your app";
  routeForm.append(routeInput, goButton);

  const reloadButton = styledButton("Reload");
  reloadButton.title = "Reload the app and keep picking";
  const backButton = styledButton("Back");
  backButton.title = "Go back in app history";
  const closeButton = styledButton("Close");
  closeButton.title = "Close picker";

  const toolbarActions = element("div", {
    display: "flex",
    alignItems: "center",
    gap: "4px",
  });
  toolbarActions.append(reloadButton, backButton, closeButton);

  toolbar.append(bannerText, modeGroup, routeForm, toolbarActions);

  const panel = element("div", {
    position: "fixed",
    bottom: "20px",
    left: "50%",
    transform: "translateX(-50%)",
    zIndex: "2147483647",
    width: "min(680px, calc(100vw - 24px))",
    padding: "12px 14px",
    borderRadius: "14px",
    background: "rgba(15, 15, 15, 0.96)",
    border: "1px solid rgba(250, 250, 250, 0.12)",
    color: PAPER,
    font: `400 12px/1.45 ${FONT_SANS}`,
    boxShadow: "0 20px 50px rgba(15, 15, 15, 0.38)",
    boxSizing: "border-box",
    display: "none",
    flexDirection: "column",
    gap: "9px",
    pointerEvents: "auto",
  });

  const status = element("span", {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
  });
  status.setAttribute("aria-live", "polite");

  root.append(highlight, label, toolbar, panel, status);
  document.body.append(root);

  let session: PickerSessionInfo | null = null;
  let mode: Mode = "pick";
  let hovered: Element | null = null;
  let lineage: Element[] = [];
  let lineageIndex = -1;
  let selected: Element | null = null;
  let saved: SavedSelection | null = null;
  let lastError: string | null = null;
  let routeError: string | null = null;
  let busy = false;
  let destroyed = false;
  let lastPath = window.location.pathname || "/";
  let routeDirty = false;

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
  }

  function renderHighlight() {
    const node = selected ?? hovered;

    if (!node || mode !== "pick" || saved) {
      clearHighlight();
      return;
    }

    const rect = node.getBoundingClientRect();
    Object.assign(highlight.style, {
      display: "block",
      top: `${rect.top}px`,
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });

    const selector = previewFor(node);
    label.textContent = selected === node ? `Selected · ${selector}` : selector;
    label.style.display = "block";

    const height = label.offsetHeight;
    const top =
      rect.top > height + 12
        ? rect.top - height - 6
        : Math.min(window.innerHeight - height - 4, rect.bottom + 6);
    const left = Math.max(
      4,
      Math.min(rect.left, window.innerWidth - label.offsetWidth - 8),
    );

    Object.assign(label.style, {
      top: `${Math.max(4, top)}px`,
      left: `${left}px`,
    });
  }

  function updateModeButtons() {
    for (const [button, active] of [
      [pickModeButton, mode === "pick"],
      [interactModeButton, mode === "interact"],
    ] as const) {
      Object.assign(button.style, {
        background: active ? ACCENT : "transparent",
        color: active ? "#ffffff" : "rgba(250, 250, 250, 0.72)",
      });
      button.setAttribute("aria-pressed", String(active));
    }
  }

  function applyMode() {
    root.style.pointerEvents = mode === "interact" ? "none" : "auto";
    root.style.cursor = mode === "interact" ? "default" : "crosshair";
    updateModeButtons();
    renderHighlight();
  }

  function refreshChrome() {
    updateModeButtons();

    const ready = session !== null && !busy;
    setButtonDisabled(pickModeButton, !ready);
    setButtonDisabled(interactModeButton, !ready);
    routeInput.disabled = !ready;
    routeInput.style.opacity = ready ? "1" : "0.55";
    setButtonDisabled(goButton, !ready);
    setButtonDisabled(reloadButton, !ready);
    setButtonDisabled(backButton, !ready);
    setButtonDisabled(closeButton, false);

    if (!session) {
      return;
    }

    const context = `${session.environmentKind.toLowerCase()} · ${session.flowName}`;

    if (busy) {
      bannerTitle.textContent = "Saving…";
      bannerHint.textContent = "Storing the step in your draft tour…";
    } else if (routeError) {
      bannerTitle.textContent = `Picking for ${session.projectName}`;
      bannerHint.textContent = routeError;
    } else if (saved) {
      bannerTitle.textContent = "Target saved";
      bannerHint.textContent = `${context} · step ${saved.stepPosition + 1} · ${saved.selector}`;
    } else if (lastError) {
      bannerTitle.textContent = "Could not save target";
      bannerHint.textContent = lastError;
    } else if (mode === "interact") {
      bannerTitle.textContent = `Picking for ${session.projectName}`;
      bannerHint.textContent = `${context} · Interact mode: clicks pass through to your app`;
    } else {
      bannerTitle.textContent = `Picking for ${session.projectName}`;
      bannerHint.textContent = `${context} · Move to highlight · click to select · ↑/↓ parent/child`;
    }
  }

  function syncRoute(force = false) {
    const path = window.location.pathname || "/";

    if (path !== lastPath) {
      lastPath = path;
      routeDirty = false;
      routeError = null;
      routeInput.style.borderColor = "rgba(250, 250, 250, 0.18)";

      if (!saved && !busy) {
        selected = null;
        lineage = [];
        lineageIndex = -1;
        hovered = null;
        lastError = null;
        renderPanel();
        renderHighlight();
        refreshChrome();
      }
    }

    if (
      force ||
      (document.activeElement !== routeInput && !routeDirty)
    ) {
      routeInput.value = path;
    }
  }

  function renderPanel() {
    panel.replaceChildren();

    if (saved && session) {
      panel.style.display = "flex";

      const message = element("div", {
        display: "flex",
        flexWrap: "wrap",
        alignItems: "baseline",
        gap: "2px",
        fontSize: "12px",
      });

      const savedLabel = document.createElement("span");
      savedLabel.style.fontWeight = "600";
      savedLabel.textContent = "Target saved";

      const selectorNode = document.createElement("span");
      Object.assign(selectorNode.style, {
        fontFamily: FONT_MONO,
        fontSize: "11px",
        wordBreak: "break-all",
        opacity: "0.9",
      });
      selectorNode.textContent = saved.selector;

      const stepNode = document.createElement("span");
      stepNode.style.opacity = "0.72";
      stepNode.textContent = ` · step ${saved.stepPosition + 1}`;

      message.append(
        savedLabel,
        document.createTextNode(" · "),
        selectorNode,
        stepNode,
      );

      const actions = element("div", {
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: "6px",
      });

      const pickAnother = styledButton("Pick another", "primary");
      pickAnother.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        startAnotherPick();
      });

      const toursLink = document.createElement("a");
      toursLink.href = `${session.dashboardOrigin}/dashboard/projects/${session.projectId}/tours`;
      toursLink.textContent = "Back to tours ↗";
      Object.assign(toursLink.style, {
        display: "inline-flex",
        alignItems: "center",
        padding: "5px 10px",
        borderRadius: "7px",
        border: "1px solid rgba(250, 250, 250, 0.18)",
        background: "rgba(250, 250, 250, 0.08)",
        color: PAPER,
        textDecoration: "none",
        font: `600 11px/1.4 ${FONT_SANS}`,
        whiteSpace: "nowrap",
      });

      const closePanel = styledButton("Close");
      closePanel.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        close();
      });

      actions.append(pickAnother, toursLink, closePanel);
      panel.append(message, actions);
      return;
    }

    if (!selected || !session) {
      panel.style.display = "none";
      return;
    }

    panel.style.display = "flex";

    const summary = summarizeElement(selected);
    const route = window.location.pathname || "/";

    const meta = element("div", {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "4px 10px",
      fontSize: "11px",
      opacity: "0.72",
    });

    const summaryNode = document.createElement("span");
    summaryNode.textContent = summary;

    const routeNode = document.createElement("span");
    routeNode.style.fontFamily = FONT_MONO;
    routeNode.textContent = `route ${route}`;

    meta.append(summaryNode, routeNode);

    const selectorBox = element("div", {
      padding: "7px 9px",
      borderRadius: "8px",
      background: "rgba(250, 250, 250, 0.07)",
      border: "1px solid rgba(250, 250, 250, 0.1)",
      font: `500 11px/1.45 ${FONT_MONO}`,
      wordBreak: "break-all",
      color: PAPER,
    });
    selectorBox.textContent = previewFor(selected);

    const actions = element("div", {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "6px",
    });

    const parentButton = styledButton("↑ Parent");
    const childButton = styledButton("↓ Child");
    const repickButton = styledButton("Re-pick");
    const saveButton = styledButton(busy ? "Saving…" : "Save step", "primary");

    setButtonDisabled(parentButton, busy || lineageIndex <= 0);
    setButtonDisabled(childButton, busy || lineageIndex >= lineage.length - 1);
    setButtonDisabled(repickButton, busy);
    setButtonDisabled(saveButton, busy);

    parentButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!busy) applySelection(lineageIndex - 1);
    });

    childButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!busy) applySelection(lineageIndex + 1);
    });

    repickButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!busy) startAnotherPick();
    });

    saveButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void saveSelection();
    });

    actions.append(parentButton, childButton, repickButton, saveButton);

    if (lastError) {
      const errorNode = element("div", {
        color: "#fca5a5",
        fontSize: "11px",
      });
      errorNode.textContent = lastError;
      panel.append(meta, selectorBox, errorNode, actions);
    } else {
      panel.append(meta, selectorBox, actions);
    }
  }

  function lineageFor(node: Element): Element[] {
    const chain: Element[] = [];
    let current: Element | null = node;

    while (
      current &&
      current !== document.body &&
      current !== document.documentElement &&
      !isPickerNode(current)
    ) {
      chain.unshift(current);
      current = current.parentElement;
    }

    return chain;
  }

  function selectNode(node: Element, altKey: boolean) {
    const chain = lineageFor(node);
    if (chain.length === 0) return;

    const index = altKey && chain.length > 1 ? chain.length - 2 : chain.length - 1;

    lineage = chain;
    lineageIndex = index;
    selected = chain[index] ?? node;
    lastError = null;
    routeError = null;
    routeInput.style.borderColor = "rgba(250, 250, 250, 0.18)";

    renderHighlight();
    renderPanel();
    refreshChrome();
    status.textContent = `Selected ${previewFor(selected)}`;
  }

  function applySelection(index: number) {
    if (index < 0 || index >= lineage.length) return;

    lineageIndex = index;
    selected = lineage[index] ?? null;
    lastError = null;

    if (!selected) return;

    renderHighlight();
    renderPanel();
    refreshChrome();
    status.textContent = `Selected ${previewFor(selected)}`;
  }

  function startAnotherPick() {
    if (busy) return;

    saved = null;
    lastError = null;
    routeError = null;
    routeInput.style.borderColor = "rgba(250, 250, 250, 0.18)";
    selected = null;
    lineage = [];
    lineageIndex = -1;
    hovered = null;

    if (mode !== "pick") {
      mode = "pick";
      applyMode();
    }

    syncRoute();
    renderHighlight();
    renderPanel();
    refreshChrome();
    status.textContent = "Ready to pick";
  }

  function setRouteError(message: string) {
    routeError = message;
    routeInput.style.borderColor = "#f87171";
    refreshChrome();
    status.textContent = message;
  }

  async function saveSelection() {
    if (busy || !session || !selected) return;

    busy = true;
    lastError = null;
    routeError = null;
    routeInput.style.borderColor = "rgba(250, 250, 250, 0.18)";
    refreshChrome();
    renderPanel();
    status.textContent = "Saving selection";

    let selection: PickerSelection;

    try {
      selection = createSelection(selected);
    } catch (error) {
      busy = false;
      lastError = error instanceof Error ? error.message : "Selection failed.";
      refreshChrome();
      renderPanel();
      return;
    }

    try {
      const result = await submitPickerSelection(
        session.dashboardOrigin,
        session.sessionId,
        selection,
      );

      if (destroyed) return;

      saved = {
        selector: selection.selector,
        stepPosition: result.stepPosition,
      };
      selected = null;
      lineage = [];
      lineageIndex = -1;
      hovered = null;
      busy = false;

      status.textContent = `Saved ${selection.selector}`;
      refreshChrome();
      renderPanel();
      renderHighlight();
      options.onSaved?.(result);
    } catch (error) {
      if (destroyed) return;

      busy = false;
      lastError = messageFor(error, "The dashboard rejected the selection.");
      refreshChrome();
      renderPanel();
    }
  }

  function setMode(next: Mode) {
    if (busy || !session || mode === next) return;

    mode = next;
    hovered = null;
    applyMode();
    syncRoute();
    renderPanel();
    refreshChrome();
    status.textContent = mode === "interact" ? "Interact mode" : "Pick mode";
  }

  function navigateToRoute() {
    if (busy || !session) return;

    const raw = routeInput.value.trim();

    if (
      !raw ||
      !raw.startsWith("/") ||
      raw.startsWith("//") ||
      raw.includes("\\") ||
      raw.includes("://")
    ) {
      setRouteError(
        "Enter a same-app path starting with /, for example /projects.",
      );
      routeInput.focus();
      return;
    }

    let target: URL;

    try {
      target = new URL(raw, window.location.origin);
    } catch {
      setRouteError("That route is not a valid path in this app.");
      routeInput.focus();
      return;
    }

    if (target.origin !== window.location.origin) {
      setRouteError("The picker can only open a route on this app's origin.");
      routeInput.focus();
      return;
    }

    routeError = null;
    routeInput.style.borderColor = "rgba(250, 250, 250, 0.18)";
    routeDirty = false;

    const next = `${target.pathname}${target.search}${target.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    if (next === current) {
      window.location.reload();
      return;
    }

    window.location.assign(next);
  }

  function onPointerMove(event: PointerEvent) {
    if (mode !== "pick" || saved || busy || !session) return;

    const target = event.target;
    if (target instanceof Element && target !== root && isPickerNode(target)) {
      return;
    }

    syncRoute();

    if (selected) return;

    const node = targetAt(event.clientX, event.clientY);
    if (node !== hovered) {
      hovered = node;
      renderHighlight();
    }
  }

  function onPointerLeave() {
    if (mode !== "pick" || saved || selected) return;
    if (hovered !== null) {
      hovered = null;
      renderHighlight();
    }
  }

  function onClick(event: MouseEvent) {
    const target = event.target as Element | null;

    // Let the picker's own toolbar and selection panel behave normally.
    if (target && target !== root && isPickerNode(target)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (mode !== "pick" || saved || busy || !session) return;

    const node = targetAt(event.clientX, event.clientY);
    if (node) {
      selectNode(node, event.altKey);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (destroyed || event.defaultPrevented) return;

    if (event.key === "Escape") {
      if (mode === "pick" && !isTypingTarget(event.target)) {
        event.preventDefault();
        close();
      }
      return;
    }

    if (mode !== "pick" || saved || busy || !session) return;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    if (isTypingTarget(event.target)) return;
    if (!selected || lineage.length === 0) return;

    if (event.key === "ArrowUp") {
      if (lineageIndex <= 0) return;
      event.preventDefault();
      applySelection(lineageIndex - 1);
    } else {
      if (lineageIndex >= lineage.length - 1) return;
      event.preventDefault();
      applySelection(lineageIndex + 1);
    }
  }

  function onViewportChange() {
    if (mode === "pick" && !saved) {
      renderHighlight();
    }
  }

  function onPopState() {
    routeDirty = false;
    syncRoute(true);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    root.removeEventListener("pointermove", onPointerMove);
    root.removeEventListener("pointerleave", onPointerLeave);
    root.removeEventListener("click", onClick);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("scroll", onViewportChange, true);
    window.removeEventListener("resize", onViewportChange);
    window.removeEventListener("popstate", onPopState);
    root.remove();
  }

  /** A user-initiated exit. Unmount-driven cleanup must not call `onClose`. */
  function close() {
    if (destroyed) return;
    destroy();
    options.onClose?.();
  }

  pickModeButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    setMode("pick");
  });

  interactModeButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    setMode("interact");
  });

  routeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    event.stopPropagation();
    navigateToRoute();
  });

  routeInput.addEventListener("input", () => {
    routeDirty = true;
    if (routeError) {
      routeError = null;
      routeInput.style.borderColor =
        document.activeElement === routeInput
          ? ACCENT
          : "rgba(250, 250, 250, 0.18)";
      refreshChrome();
    }
  });

  routeInput.addEventListener("focus", () => {
    if (!routeDirty) {
      const path = window.location.pathname || "/";
      if (routeInput.value !== path) routeInput.value = path;
    }
    routeInput.style.borderColor = routeError
      ? "#f87171"
      : ACCENT;
  });

  routeInput.addEventListener("blur", () => {
    routeInput.style.borderColor = routeError
      ? "#f87171"
      : "rgba(250, 250, 250, 0.18)";
  });

  reloadButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!busy && session) window.location.reload();
  });

  backButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!busy && session) window.history.back();
  });

  closeButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    close();
  });

  root.addEventListener("pointermove", onPointerMove);
  root.addEventListener("pointerleave", onPointerLeave);
  root.addEventListener("click", onClick);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("scroll", onViewportChange, true);
  window.addEventListener("resize", onViewportChange);
  window.addEventListener("popstate", onPopState);

  applyMode();
  refreshChrome();

  void fetchPickerSession(options.dashboardOrigin, options.sessionId)
    .then((info) => {
      if (destroyed) return;
      session = info;
      syncRoute(true);
      refreshChrome();
      renderPanel();
      status.textContent = "Picker ready";
    })
    .catch((error: unknown) => {
      if (destroyed) return;
      session = null;
      refreshChrome();
      bannerTitle.textContent = "Picker session unavailable";
      bannerHint.textContent = messageFor(
        error,
        "This picker session is not valid.",
      );
      panel.style.display = "none";
      status.textContent = "Picker session unavailable";
    });

  return { destroy };
}
