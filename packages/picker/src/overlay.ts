import {
  describeTargetElement,
  type PickerStepSummary,
} from "@onboarding/schemas";
import { buildCandidates, createSelection } from "./capture";
import {
  fetchPickerSession,
  removePickerSelection,
  submitPickerSelection,
  type PickerSessionInfo,
} from "./client";

const ROOT_ATTRIBUTE = "data-onboarding-picker-root";
const STYLE_ID = "mavcue-picker-styles";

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

const PICKER_CSS = `
[${ROOT_ATTRIBUTE}] {
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  cursor: crosshair;
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #f4f4f5;
  -webkit-font-smoothing: antialiased;
  text-align: left;
}
[${ROOT_ATTRIBUTE}],
[${ROOT_ATTRIBUTE}] * {
  box-sizing: border-box;
}
[${ROOT_ATTRIBUTE}] [hidden] {
  display: none !important;
}
[${ROOT_ATTRIBUTE}].is-interact {
  pointer-events: none;
  cursor: default;
}
[${ROOT_ATTRIBUTE}].is-interact .mavcue-pk-toolbar,
[${ROOT_ATTRIBUTE}].is-interact .mavcue-pk-panel,
[${ROOT_ATTRIBUTE}].is-interact .mavcue-pk-tray {
  pointer-events: auto;
}
.mavcue-pk-card {
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(17, 17, 20, 0.96);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.38), 0 2px 8px rgba(0, 0, 0, 0.24);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.mavcue-pk-toolbar {
  position: fixed;
  top: 14px;
  left: 50%;
  z-index: 2147483647;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  width: max-content;
  max-width: calc(100vw - 24px);
  padding: 8px 10px;
  border-radius: 14px;
  transform: translateX(-50%);
  font-size: 12px;
  line-height: 1.4;
}
.mavcue-pk-context {
  display: flex;
  min-width: 0;
  max-width: 270px;
  flex-direction: column;
  gap: 1px;
  padding: 0 4px 0 2px;
}
.mavcue-pk-title {
  overflow: hidden;
  color: #fafafa;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: -0.01em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mavcue-pk-hint {
  overflow: hidden;
  color: rgba(250, 250, 250, 0.64);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mavcue-pk-segmented {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 9px;
  background: rgba(250, 250, 250, 0.07);
}
.mavcue-pk-segmented .mavcue-pk-btn {
  height: 24px;
  padding: 0 8px;
  border-color: transparent;
  background: transparent;
  color: rgba(250, 250, 250, 0.7);
  font-size: 11px;
}
.mavcue-pk-segmented .mavcue-pk-btn:hover:not(:disabled) {
  background: rgba(250, 250, 250, 0.08);
  color: #fff;
}
.mavcue-pk-segmented .mavcue-pk-btn.is-active {
  background: #444ce7;
  color: #fff;
}
.mavcue-pk-route {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0;
}
.mavcue-pk-route-label {
  color: rgba(250, 250, 250, 0.52);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.mavcue-pk-input {
  width: 108px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid rgba(250, 250, 250, 0.18);
  border-radius: 7px;
  outline: none;
  background: rgba(250, 250, 250, 0.06);
  color: #fafafa;
  font: 500 11px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  transition: border-color 120ms ease, background 120ms ease;
}
.mavcue-pk-input::placeholder {
  color: rgba(250, 250, 250, 0.4);
}
.mavcue-pk-input:focus {
  border-color: #818cf8;
  background: rgba(250, 250, 250, 0.1);
}
.mavcue-pk-input:disabled {
  opacity: 0.5;
}
.mavcue-pk-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.mavcue-pk-spacer {
  flex: 1;
}
.mavcue-pk-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 9px;
  border: 1px solid rgba(250, 250, 250, 0.16);
  border-radius: 7px;
  background: rgba(250, 250, 250, 0.07);
  color: #fafafa;
  font: 600 11px/1.4 inherit;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: background 120ms ease, border-color 120ms ease, opacity 120ms ease, color 120ms ease;
}
.mavcue-pk-btn:hover:not(:disabled) {
  border-color: rgba(250, 250, 250, 0.28);
  background: rgba(250, 250, 250, 0.12);
}
.mavcue-pk-btn:focus-visible,
.mavcue-pk-link:focus-visible,
.mavcue-pk-remove:focus-visible,
.mavcue-pk-close:focus-visible {
  outline: 2px solid #93c5fd;
  outline-offset: 2px;
}
.mavcue-pk-btn:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
.mavcue-pk-btn.is-primary {
  border-color: #444ce7;
  background: #444ce7;
  color: #fff;
}
.mavcue-pk-btn.is-primary:hover:not(:disabled) {
  border-color: #5560f0;
  background: #5560f0;
}
.mavcue-pk-btn.is-quiet {
  border-color: transparent;
  background: transparent;
  color: rgba(250, 250, 250, 0.72);
}
.mavcue-pk-btn.is-quiet:hover:not(:disabled) {
  background: rgba(250, 250, 250, 0.08);
  color: #fff;
}
.mavcue-pk-btn.is-active {
  border-color: rgba(129, 140, 248, 0.6);
  background: rgba(68, 76, 231, 0.24);
  color: #fff;
}
.mavcue-pk-badge {
  display: inline-grid;
  place-items: center;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 999px;
  background: rgba(250, 250, 250, 0.16);
  color: #fff;
  font-size: 9.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.mavcue-pk-highlight {
  position: fixed;
  z-index: 2147483645;
  display: none;
  border: 2px solid #6366f1;
  border-radius: 7px;
  background: rgba(68, 76, 231, 0.09);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.55), 0 10px 28px rgba(15, 15, 15, 0.14);
  pointer-events: none;
  transition: top 50ms linear, left 50ms linear, width 50ms linear, height 50ms linear;
}
.mavcue-pk-highlight.is-selected {
  border-color: #818cf8;
  background: rgba(68, 76, 231, 0.14);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.7), 0 12px 32px rgba(68, 76, 231, 0.22);
}
.mavcue-pk-hoverlabel {
  position: fixed;
  z-index: 2147483647;
  display: none;
  max-width: 380px;
  overflow: hidden;
  padding: 4px 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 6px;
  background: rgba(15, 15, 17, 0.94);
  color: #fafafa;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
}
.mavcue-pk-panel {
  position: fixed;
  bottom: 20px;
  left: 50%;
  z-index: 2147483647;
  display: none;
  width: min(560px, calc(100vw - 24px));
  transform: translateX(-50%);
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 14px;
  color: #f4f4f5;
  font-size: 12px;
  line-height: 1.45;
}
.mavcue-pk-panel.is-open {
  display: flex;
}
.mavcue-pk-eyebrow {
  margin: 0;
  color: rgba(250, 250, 250, 0.54);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}
.mavcue-pk-selected-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}
.mavcue-pk-selected-label {
  margin: 0;
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.015em;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.mavcue-pk-route-pill {
  display: inline-flex;
  align-items: center;
  flex: none;
  height: 21px;
  padding: 0 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 6px;
  background: rgba(250, 250, 250, 0.06);
  color: rgba(250, 250, 250, 0.68);
  font: 500 10px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.mavcue-pk-panel-hint {
  margin: 0;
  color: rgba(250, 250, 250, 0.62);
  font-size: 11.5px;
  line-height: 1.5;
}
.mavcue-pk-tech {
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  background: rgba(250, 250, 250, 0.04);
}
.mavcue-pk-tech summary {
  padding: 6px 9px;
  color: rgba(250, 250, 250, 0.56);
  font-size: 10.5px;
  font-weight: 500;
  cursor: pointer;
  user-select: none;
}
.mavcue-pk-tech summary:hover {
  color: rgba(250, 250, 250, 0.84);
}
.mavcue-pk-tech code {
  display: block;
  padding: 0 9px 8px;
  color: #c7d2fe;
  font: 500 10.5px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  overflow-wrap: anywhere;
}
.mavcue-pk-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.mavcue-pk-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 9px;
  border: 1px solid rgba(250, 250, 250, 0.16);
  border-radius: 7px;
  background: rgba(250, 250, 250, 0.07);
  color: #fafafa;
  font-size: 11px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}
.mavcue-pk-link:hover {
  border-color: rgba(250, 250, 250, 0.28);
  background: rgba(250, 250, 250, 0.12);
}
.mavcue-pk-saved-head {
  display: flex;
  align-items: center;
  gap: 9px;
}
.mavcue-pk-saved-check {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  flex: none;
  border-radius: 999px;
  background: rgba(34, 197, 94, 0.16);
  color: #86efac;
  font-size: 12px;
  font-weight: 700;
}
.mavcue-pk-saved-title {
  margin: 0;
  color: #fff;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.mavcue-pk-saved-sub {
  margin: 1px 0 0;
  color: rgba(250, 250, 250, 0.6);
  font-size: 11px;
}
.mavcue-pk-saved-target {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding: 9px 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 9px;
  background: rgba(250, 250, 250, 0.045);
}
.mavcue-pk-saved-target-title {
  min-width: 0;
  flex: 1;
  color: #fafafa;
  font-size: 12px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.mavcue-pk-saved-target-label {
  color: rgba(250, 250, 250, 0.58);
  font-size: 11px;
}
.mavcue-pk-tray {
  position: fixed;
  top: 74px;
  right: 14px;
  bottom: 14px;
  z-index: 2147483647;
  display: flex;
  width: min(338px, calc(100vw - 24px));
  flex-direction: column;
  overflow: hidden;
  border-radius: 14px;
  color: #f4f4f5;
  font-size: 12px;
}
.mavcue-pk-tray-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 14px 11px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.mavcue-pk-tray-title {
  margin: 3px 0 0;
  color: #fff;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.mavcue-pk-close {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  flex: none;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: rgba(250, 250, 250, 0.56);
  font: 500 15px/1 inherit;
  cursor: pointer;
}
.mavcue-pk-close:hover {
  background: rgba(250, 250, 250, 0.08);
  color: #fff;
}
.mavcue-pk-tray-list {
  flex: 1;
  margin: 0;
  padding: 6px;
  overflow-y: auto;
  list-style: none;
  overscroll-behavior: contain;
}
.mavcue-pk-tray-empty {
  margin: 0;
  padding: 20px 16px;
  color: rgba(250, 250, 250, 0.56);
  font-size: 12px;
  line-height: 1.55;
}
.mavcue-pk-step {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 8px;
  border-radius: 9px;
}
.mavcue-pk-step + .mavcue-pk-step {
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}
.mavcue-pk-step:hover {
  background: rgba(250, 250, 250, 0.045);
}
.mavcue-pk-step-num {
  display: grid;
  place-items: center;
  width: 21px;
  height: 21px;
  flex: none;
  border: 1px solid rgba(129, 140, 248, 0.35);
  border-radius: 6px;
  background: rgba(68, 76, 231, 0.18);
  color: #c7d2fe;
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.mavcue-pk-step-copy {
  min-width: 0;
  flex: 1;
}
.mavcue-pk-step-title {
  margin: 0;
  overflow: hidden;
  color: #fafafa;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mavcue-pk-step-meta {
  margin: 2px 0 0;
  overflow: hidden;
  color: rgba(250, 250, 250, 0.56);
  font-size: 10.5px;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mavcue-pk-remove {
  flex: none;
  height: 22px;
  padding: 0 7px;
  border: 1px solid rgba(250, 250, 250, 0.12);
  border-radius: 6px;
  background: transparent;
  color: rgba(250, 250, 250, 0.64);
  font: 600 10px/1 inherit;
  cursor: pointer;
}
.mavcue-pk-remove:hover:not(:disabled) {
  border-color: rgba(248, 113, 113, 0.4);
  background: rgba(248, 113, 113, 0.12);
  color: #fca5a5;
}
.mavcue-pk-remove:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
.mavcue-pk-tray-foot {
  margin: 0;
  padding: 10px 14px 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  color: rgba(250, 250, 250, 0.48);
  font-size: 10.5px;
  line-height: 1.5;
}
.mavcue-pk-error {
  margin: 0;
  color: #fca5a5;
  font-size: 11px;
  line-height: 1.45;
}
@media (max-width: 720px) {
  .mavcue-pk-toolbar {
    top: 8px;
    gap: 6px;
    width: calc(100vw - 16px);
    padding: 8px;
  }
  .mavcue-pk-context {
    max-width: calc(100vw - 48px);
    flex: 1 1 160px;
  }
  .mavcue-pk-route-label {
    display: none;
  }
  .mavcue-pk-input {
    width: 86px;
  }
  .mavcue-pk-panel {
    bottom: 10px;
  }
  .mavcue-pk-tray {
    top: 112px;
    right: 8px;
    bottom: 8px;
    width: calc(100vw - 16px);
  }
}
`;

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = PICKER_CSS;
  document.head.append(style);
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function buttonNode(
  label: string,
  className = "mavcue-pk-btn",
): HTMLButtonElement {
  const node = element("button", className);
  node.type = "button";
  node.textContent = label;
  return node;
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

function elementLabel(node: Element): string {
  const tagName = node.tagName.toLowerCase();
  const role = node.getAttribute("role")?.trim() || undefined;
  const ariaLabel = node.getAttribute("aria-label")?.trim() || undefined;
  const text =
    node.textContent?.replace(/\s+/g, " ").trim().slice(0, 160) || undefined;

  return describeTargetElement({ tagName, role, ariaLabel, text }) || "Element";
}

function messageFor(error: unknown, fallback: string): string {
  if (error instanceof TypeError) {
    // A failed CORS check or an unreachable dashboard surfaces as "Failed to
    // fetch"; the wording matters more than the browser's.
    return "Could not reach Mavcue. Check your connection, then try again.";
  }

  return error instanceof Error ? error.message : fallback;
}

function environmentLabel(kind: string): string {
  switch (kind) {
    case "DEVELOPMENT":
      return "Development";
    case "STAGING":
      return "Staging";
    case "PRODUCTION":
      return "Production";
    default:
      return kind.charAt(0) + kind.slice(1).toLowerCase();
  }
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

  ensureStyles();

  const root = element("div");
  root.setAttribute(ROOT_ATTRIBUTE, "session");

  const highlight = element("div", "mavcue-pk-highlight");
  const label = element("div", "mavcue-pk-hoverlabel");

  const toolbar = element("div", "mavcue-pk-toolbar mavcue-pk-card");
  toolbar.setAttribute("role", "dialog");
  toolbar.setAttribute("aria-label", "Mavcue element picker");

  const bannerText = element("div", "mavcue-pk-context");
  const bannerTitle = element("span", "mavcue-pk-title");
  bannerTitle.textContent = "Loading picker…";
  const bannerHint = element("span", "mavcue-pk-hint");
  bannerHint.textContent = "Connecting to Mavcue";
  bannerText.append(bannerTitle, bannerHint);

  const modeGroup = element("div", "mavcue-pk-segmented");
  modeGroup.setAttribute("role", "group");
  modeGroup.setAttribute("aria-label", "Picker mode");
  const pickModeButton = buttonNode("Pick");
  pickModeButton.title = "Pick an element in the app";
  const interactModeButton = buttonNode("Interact");
  interactModeButton.title = "Use your app normally, then switch back to Pick";
  modeGroup.append(pickModeButton, interactModeButton);

  const routeForm = element("form", "mavcue-pk-route");
  routeForm.setAttribute("aria-label", "Go to app page");
  const routeLabel = element("span", "mavcue-pk-route-label");
  routeLabel.textContent = "Page";
  const routeInput = element("input", "mavcue-pk-input");
  routeInput.type = "text";
  routeInput.value = window.location.pathname || "/";
  routeInput.placeholder = "/path";
  routeInput.spellcheck = false;
  routeInput.autocomplete = "off";
  routeInput.setAttribute("aria-label", "App page path");
  const goButton = buttonNode("Go");
  goButton.type = "submit";
  goButton.title = "Open this page in the app";
  routeForm.append(routeLabel, routeInput, goButton);

  const trayToggle = buttonNode("Steps");
  const trayCount = element("span", "mavcue-pk-badge");
  trayCount.textContent = "0";
  trayToggle.append(trayCount);
  trayToggle.setAttribute("aria-expanded", "false");
  trayToggle.title = "Show steps already in this tour";

  const reloadButton = buttonNode("Reload", "mavcue-pk-btn is-quiet");
  reloadButton.title = "Reload the app and keep picking";
  const backButton = buttonNode("Back", "mavcue-pk-btn is-quiet");
  backButton.title = "Go back in app history";
  const closeButton = buttonNode("Close", "mavcue-pk-btn is-quiet");
  closeButton.title = "Close picker";

  const toolActions = element("div", "mavcue-pk-tools");
  toolActions.append(trayToggle, reloadButton, backButton, closeButton);

  toolbar.append(bannerText, modeGroup, routeForm, toolActions);

  const tray = element("aside", "mavcue-pk-tray mavcue-pk-card");
  tray.setAttribute("aria-label", "Steps in this tour");
  tray.hidden = true;

  const trayHead = element("div", "mavcue-pk-tray-head");
  const trayHeadCopy = element("div");
  const trayEyebrow = element("p", "mavcue-pk-eyebrow");
  trayEyebrow.textContent = "Tour steps";
  const trayTitle = element("h2", "mavcue-pk-tray-title");
  trayTitle.textContent = "Your tour";
  trayHeadCopy.append(trayEyebrow, trayTitle);
  const trayClose = element("button", "mavcue-pk-close");
  trayClose.type = "button";
  trayClose.textContent = "×";
  trayClose.setAttribute("aria-label", "Close steps");
  trayHead.append(trayHeadCopy, trayClose);

  const trayList = element("ol", "mavcue-pk-tray-list");
  const trayEmpty = element("p", "mavcue-pk-tray-empty");
  trayEmpty.textContent =
    "No steps yet. Click an element in your app to add the first step.";
  const trayFoot = element("p", "mavcue-pk-tray-foot");
  trayFoot.textContent =
    "Steps picked in this session can be removed here. Edit titles and messages in Mavcue.";
  tray.append(trayHead, trayList, trayEmpty, trayFoot);

  const panel = element("div", "mavcue-pk-panel mavcue-pk-card");

  const status = element("span");
  status.style.position = "absolute";
  status.style.width = "1px";
  status.style.height = "1px";
  status.style.overflow = "hidden";
  status.style.clip = "rect(0 0 0 0)";
  status.setAttribute("aria-live", "polite");

  root.append(highlight, label, toolbar, tray, panel, status);
  document.body.append(root);

  let session: PickerSessionInfo | null = null;
  let mode: Mode = "pick";
  let hovered: Element | null = null;
  let lineage: Element[] = [];
  let lineageIndex = -1;
  let selected: Element | null = null;
  let saved: PickerStepSummary | null = null;
  let lastError: string | null = null;
  let routeError: string | null = null;
  let busy = false;
  let destroyed = false;
  let lastPath = window.location.pathname || "/";
  let routeDirty = false;
  let trayOpen = false;

  const previewCache = new WeakMap<Element, string>();

  function selectorFor(node: Element): string {
    const cached = previewCache.get(node);
    if (cached) return cached;

    const value = buildCandidates(node)[0]?.selector ?? "No stable selector";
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
    const isSelected = selected === node;
    highlight.classList.toggle("is-selected", isSelected);
    Object.assign(highlight.style, {
      display: "block",
      top: `${rect.top}px`,
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });

    const name = elementLabel(node);
    label.textContent = isSelected ? `Selected · ${name}` : name;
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
    const pairs = [
      [pickModeButton, mode === "pick"],
      [interactModeButton, mode === "interact"],
    ] as const;

    for (const [button, active] of pairs) {
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  }

  function applyMode() {
    root.classList.toggle("is-interact", mode === "interact");
    updateModeButtons();
    renderHighlight();
  }

  function contextLine(): string {
    if (!session) return "";

    return `${session.projectName} · ${environmentLabel(session.environmentKind)}`;
  }

  function refreshChrome() {
    updateModeButtons();

    const ready = session !== null && !busy;
    pickModeButton.disabled = !ready;
    interactModeButton.disabled = !ready;
    routeInput.disabled = !ready;
    goButton.disabled = !ready;
    reloadButton.disabled = !ready;
    backButton.disabled = !ready;
    closeButton.disabled = false;
    trayToggle.disabled = !ready;
    trayToggle.classList.toggle("is-active", trayOpen && ready);
    trayToggle.setAttribute(
      "aria-expanded",
      String(trayOpen && session !== null),
    );
    trayCount.textContent = String(session?.steps.length ?? 0);

    if (!session) {
      return;
    }

    const context = contextLine();

    if (busy) {
      bannerTitle.textContent = "Saving…";
      bannerHint.textContent = "Adding this element to your draft tour.";
    } else if (routeError) {
      bannerTitle.textContent = `Add steps to “${session.flowName}”`;
      bannerHint.textContent = routeError;
    } else if (saved) {
      bannerTitle.textContent = `Step ${saved.position + 1} added`;
      bannerHint.textContent = `${context} · ${session.steps.length} step${
        session.steps.length === 1 ? "" : "s"
      } in this tour`;
    } else if (lastError) {
      bannerTitle.textContent = "Could not save selection";
      bannerHint.textContent = lastError;
    } else if (mode === "interact") {
      bannerTitle.textContent = `Add steps to “${session.flowName}”`;
      bannerHint.textContent = `${context} · Interact mode — use your app, then switch back to Pick`;
    } else if (selected) {
      bannerTitle.textContent = `Add steps to “${session.flowName}”`;
      bannerHint.textContent = `${context} · Save this step or pick a parent or child`;
    } else {
      bannerTitle.textContent = `Add steps to “${session.flowName}”`;
      bannerHint.textContent = `${context} · Click any element to add it to your tour`;
    }
  }

  function syncRoute(force = false) {
    const path = window.location.pathname || "/";

    if (path !== lastPath) {
      lastPath = path;
      routeDirty = false;
      routeError = null;

      if (!saved && !busy) {
        selected = null;
        lineage = [];
        lineageIndex = -1;
        hovered = null;
        lastError = null;
        renderPanel();
        renderTray();
        renderHighlight();
        refreshChrome();
      }
    }

    if (force || (document.activeElement !== routeInput && !routeDirty)) {
      routeInput.value = path;
    }
  }

  function renderTray() {
    tray.hidden = !trayOpen;

    if (session) {
      trayTitle.textContent = session.flowName;
    }

    trayList.replaceChildren();

    const steps = session?.steps ?? [];
    const hasSteps = steps.length > 0;
    trayList.hidden = !hasSteps;
    trayEmpty.hidden = hasSteps;

    for (const step of steps) {
      const item = element("li", "mavcue-pk-step");
      const num = element("span", "mavcue-pk-step-num");
      num.textContent = String(step.position + 1);
      const copy = element("div", "mavcue-pk-step-copy");
      const title = element("p", "mavcue-pk-step-title");
      title.textContent = step.title;
      const meta = element("p", "mavcue-pk-step-meta");
      meta.textContent = [step.label || "Element", step.route].join(" · ");
      copy.append(title, meta);
      item.append(num, copy);

      if (step.removable) {
        const remove = buttonNode("Remove", "mavcue-pk-remove");
        remove.disabled = busy;
        remove.setAttribute("aria-label", `Remove step ${step.position + 1}`);
        remove.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          void removeStep(step.id);
        });
        item.append(remove);
      }

      trayList.append(item);
    }
  }

  function renderPanel() {
    panel.replaceChildren();

    if (!session) {
      panel.classList.remove("is-open");
      return;
    }

    if (saved) {
      panel.classList.add("is-open");

      const head = element("div", "mavcue-pk-saved-head");
      const check = element("span", "mavcue-pk-saved-check");
      check.textContent = "✓";
      const headCopy = element("div");
      const title = element("p", "mavcue-pk-saved-title");
      title.textContent = `Step ${saved.position + 1} added to “${
        session.flowName
      }”`;
      const sub = element("p", "mavcue-pk-saved-sub");
      sub.textContent = "You can keep picking or edit the copy in Mavcue.";
      headCopy.append(title, sub);
      head.append(check, headCopy);

      const target = element("div", "mavcue-pk-saved-target");
      const targetTitle = element("span", "mavcue-pk-saved-target-title");
      targetTitle.textContent = saved.title;
      const routePill = element("span", "mavcue-pk-route-pill");
      routePill.textContent = saved.route;
      target.append(targetTitle, routePill);
      if (saved.label && saved.label !== saved.title) {
        const targetLabel = element("span", "mavcue-pk-saved-target-label");
        targetLabel.textContent = `Target: ${saved.label}`;
        target.append(targetLabel);
      }

      const hint = element("p", "mavcue-pk-panel-hint");
      hint.textContent =
        "Pick another element to continue the tour, or open the tour in Mavcue to edit titles and messages.";

      const actions = element("div", "mavcue-pk-actions");
      const undo = buttonNode("Undo");
      undo.disabled = busy;
      undo.title = "Remove the step you just added";
      undo.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        void removeStep(saved!.id);
      });

      const openTour = element("a", "mavcue-pk-link");
      openTour.href = `${session.dashboardOrigin}/dashboard/projects/${session.projectId}/flows/${session.flowId}`;
      openTour.target = "_blank";
      openTour.rel = "noreferrer";
      openTour.textContent = "Open tour in Mavcue ↗";

      const spacer = element("span", "mavcue-pk-spacer");
      const pickAnother = buttonNode(
        "Pick another element",
        "mavcue-pk-btn is-primary",
      );
      pickAnother.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        startAnotherPick();
      });

      actions.append(undo, openTour, spacer, pickAnother);

      if (lastError) {
        const errorNode = element("p", "mavcue-pk-error");
        errorNode.textContent = lastError;
        panel.append(head, target, hint, errorNode, actions);
      } else {
        panel.append(head, target, hint, actions);
      }
      return;
    }

    if (!selected) {
      panel.classList.remove("is-open");
      return;
    }

    panel.classList.add("is-open");

    const route = window.location.pathname || "/";
    const head = element("div", "mavcue-pk-selected-head");
    const eyebrow = element("p", "mavcue-pk-eyebrow");
    eyebrow.textContent = `Step ${session.steps.length + 1}`;
    const routePill = element("span", "mavcue-pk-route-pill");
    routePill.textContent = route;
    head.append(eyebrow, routePill);

    const labelNode = element("p", "mavcue-pk-selected-label");
    labelNode.textContent = elementLabel(selected);

    const hint = element("p", "mavcue-pk-panel-hint");
    hint.textContent =
      "Save this element as a step. Use Parent or Child to pick a nearby element.";

    const tech = element("details", "mavcue-pk-tech");
    const techSummary = element("summary");
    techSummary.textContent = "Technical selector";
    const techCode = element("code");
    techCode.textContent = selectorFor(selected);
    tech.append(techSummary, techCode);

    const actions = element("div", "mavcue-pk-actions");
    const parentButton = buttonNode("↑ Parent");
    parentButton.disabled = busy || lineageIndex <= 0;
    parentButton.title = "Select the parent element";
    parentButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!busy) applySelection(lineageIndex - 1);
    });

    const childButton = buttonNode("↓ Child");
    childButton.disabled = busy || lineageIndex >= lineage.length - 1;
    childButton.title = "Select the child element";
    childButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!busy) applySelection(lineageIndex + 1);
    });

    const repickButton = buttonNode("Pick again", "mavcue-pk-btn is-quiet");
    repickButton.disabled = busy;
    repickButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!busy) startAnotherPick();
    });

    const saveButton = buttonNode(
      busy ? "Saving…" : "Save step",
      "mavcue-pk-btn is-primary",
    );
    saveButton.disabled = busy;
    saveButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void saveSelection();
    });

    const spacer = element("span", "mavcue-pk-spacer");
    actions.append(parentButton, childButton, repickButton, spacer, saveButton);

    if (lastError) {
      const errorNode = element("p", "mavcue-pk-error");
      errorNode.textContent = lastError;
      panel.append(head, labelNode, hint, tech, errorNode, actions);
    } else {
      panel.append(head, labelNode, hint, tech, actions);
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

    const index =
      altKey && chain.length > 1 ? chain.length - 2 : chain.length - 1;

    lineage = chain;
    lineageIndex = index;
    selected = chain[index] ?? node;
    saved = null;
    lastError = null;
    routeError = null;

    renderHighlight();
    renderPanel();
    refreshChrome();
    status.textContent = `Selected ${elementLabel(selected)}`;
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
    status.textContent = `Selected ${elementLabel(selected)}`;
  }

  function startAnotherPick() {
    if (busy) return;

    saved = null;
    lastError = null;
    routeError = null;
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
    renderTray();
    refreshChrome();
    status.textContent = "Ready to pick";
  }

  function setRouteError(message: string) {
    routeError = message;
    refreshChrome();
    status.textContent = message;
  }

  async function saveSelection() {
    if (busy || !session || !selected) return;

    busy = true;
    lastError = null;
    routeError = null;
    refreshChrome();
    renderPanel();
    renderTray();
    status.textContent = "Saving selection";

    let selection;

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

      session.steps = [...session.steps, result.step].sort(
        (a, b) => a.position - b.position,
      );
      saved = result.step;
      selected = null;
      lineage = [];
      lineageIndex = -1;
      hovered = null;
      busy = false;

      status.textContent = `Saved ${result.step.title}`;
      refreshChrome();
      renderTray();
      renderPanel();
      renderHighlight();
      options.onSaved?.({
        projectId: result.projectId,
        stepPosition: result.stepPosition,
      });
    } catch (error) {
      if (destroyed) return;

      busy = false;
      lastError = messageFor(error, "The dashboard rejected the selection.");
      refreshChrome();
      renderPanel();
      renderTray();
    }
  }

  async function removeStep(stepId: string) {
    if (busy || !session) return;

    busy = true;
    lastError = null;
    refreshChrome();
    renderPanel();
    renderTray();
    status.textContent = "Removing step";

    try {
      const result = await removePickerSelection(
        session.dashboardOrigin,
        session.sessionId,
        stepId,
      );

      if (destroyed) return;

      session.steps = result.steps;
      if (saved?.id === stepId) {
        saved = null;
        selected = null;
        lineage = [];
        lineageIndex = -1;
        hovered = null;
      }
      busy = false;
      status.textContent = "Step removed";

      refreshChrome();
      renderTray();
      renderPanel();
      renderHighlight();
    } catch (error) {
      if (destroyed) return;

      busy = false;
      lastError = messageFor(error, "Could not remove the step.");
      refreshChrome();
      renderTray();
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
      setRouteError("That page path is not valid in this app.");
      routeInput.focus();
      return;
    }

    if (target.origin !== window.location.origin) {
      setRouteError("The picker can only open a page on this app's origin.");
      routeInput.focus();
      return;
    }

    routeError = null;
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

    // Let the picker's own toolbar, tray and panels behave normally.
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

    if (!document.querySelector(`[${ROOT_ATTRIBUTE}]`)) {
      document.getElementById(STYLE_ID)?.remove();
    }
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

  trayToggle.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!session) return;
    trayOpen = !trayOpen;
    renderTray();
    refreshChrome();
  });

  trayClose.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    trayOpen = false;
    renderTray();
    refreshChrome();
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
      refreshChrome();
    }
  });

  routeInput.addEventListener("focus", () => {
    if (!routeDirty) {
      const path = window.location.pathname || "/";
      if (routeInput.value !== path) routeInput.value = path;
    }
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
  renderTray();
  renderPanel();

  void fetchPickerSession(options.dashboardOrigin, options.sessionId)
    .then((info) => {
      if (destroyed) return;
      session = info;
      syncRoute(true);
      refreshChrome();
      renderTray();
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
      tray.hidden = true;
      panel.classList.remove("is-open");
      status.textContent = "Picker session unavailable";
    });

  return { destroy };
}
