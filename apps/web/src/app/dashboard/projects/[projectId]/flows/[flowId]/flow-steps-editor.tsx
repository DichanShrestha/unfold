"use client";

import { useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  LoaderCircle,
  Save,
  Trash2,
} from "lucide-react";
import { SubmitButton } from "@/components/app/feedback";
import { deleteStep, moveStep, saveAllSteps } from "./actions";

export type EditorStep = {
  id: string;
  position: number;
  type: string;
  title: string;
  body: string;
  placement: string;
  completionType: string;
  completionEvent: string;
  completionRoute: string;
  routePattern: string;
  targetSelector: string | null;
  targetLabel: string;
  health?: string;
  showProgress: boolean;
  updatedAt: string;
};

type StepValues = {
  title: string;
  body: string;
  placement: string;
  completionType: string;
  completionEvent: string;
  completionRoute: string;
  showProgress: boolean;
};

const placements = [
  { value: "auto", label: "Automatic" },
  { value: "top", label: "Above" },
  { value: "bottom", label: "Below" },
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
  { value: "center", label: "Centered" },
];

function healthLabel(health: string): string {
  switch (health) {
    case "stable":
      return "Target found";
    case "fragile":
      return "Fragile target";
    default:
      return "Check target";
  }
}

function valuesFor(step: EditorStep): StepValues {
  return {
    title: step.title,
    body: step.body,
    placement: step.placement,
    completionType: step.completionType,
    completionEvent: step.completionEvent,
    completionRoute: step.completionRoute,
    showProgress: step.showProgress,
  };
}

function valuesMatch(a: StepValues, b: StepValues): boolean {
  return (
    a.title === b.title &&
    a.body === b.body &&
    a.placement === b.placement &&
    a.completionType === b.completionType &&
    a.completionEvent === b.completionEvent &&
    a.completionRoute === b.completionRoute &&
    a.showProgress === b.showProgress
  );
}

function completionLabel(values: StepValues): string {
  switch (values.completionType) {
    case "target_click":
      return "Clicks the highlighted element";
    case "event":
      return `App event · ${values.completionEvent || "not set"}`;
    case "route_reached":
      return `Reaches ${values.completionRoute || "a page"}`;
    default:
      return "Clicks Next";
  }
}

/**
 * The whole step list is one form.
 *
 * Saving used to be one POST per step, so editing three steps meant three
 * redirects and three chances to lose a change. The server action validates
 * every step first and writes the changed rows in one transaction, while this
 * component keeps the controls live so the title in each card and the
 * unsaved-change count update as you type.
 */
export function FlowStepsEditor({
  projectId,
  flowId,
  steps,
}: {
  projectId: string;
  flowId: string;
  steps: EditorStep[];
}) {
  const [values, setValues] = useState(() => steps.map(valuesFor));
  const [baseline] = useState(() => steps.map(valuesFor));
  const [pendingAction, startAction] = useTransition();

  const dirtySteps = values.map(
    (value, index) => !valuesMatch(value, baseline[index] ?? value),
  );
  const dirtyCount = dirtySteps.filter(Boolean).length;
  const blocked = dirtyCount > 0 || pendingAction;

  function update(index: number, patch: Partial<StepValues>) {
    setValues((current) =>
      current.map((value, position) =>
        position === index ? { ...value, ...patch } : value,
      ),
    );
  }

  function discard() {
    setValues(baseline.map((value) => ({ ...value })));
  }

  function runMove(step: EditorStep, direction: "up" | "down") {
    if (blocked) {
      return;
    }

    const data = new FormData();
    data.set("projectId", projectId);
    data.set("flowId", flowId);
    data.set("stepId", step.id);
    data.set("expectedUpdatedAt", step.updatedAt);
    data.set("direction", direction);

    startAction(async () => {
      await moveStep(data);
    });
  }

  function runDelete(step: EditorStep) {
    if (blocked) {
      return;
    }

    const data = new FormData();
    data.set("projectId", projectId);
    data.set("flowId", flowId);
    data.set("stepId", step.id);
    data.set("expectedUpdatedAt", step.updatedAt);

    startAction(async () => {
      await deleteStep(data);
    });
  }

  return (
    <form action={saveAllSteps} className="dsh-editor">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="flowId" value={flowId} />
      <input type="hidden" name="stepCount" value={steps.length} />

      {steps.map((step, index) => {
        const value = values[index] ?? valuesFor(step);
        const isFirst = index === 0;
        const isLast = index === steps.length - 1;
        const dirty = dirtySteps[index] === true;
        const fieldId = `step-${step.id}`;

        return (
          <article
            key={step.id}
            id={`step-${step.id}`}
            className="dsh-editor-step"
            data-dirty={dirty ? "true" : undefined}
          >
            <input
              type="hidden"
              name={`stepId_${index}`}
              value={step.id}
            />
            <input
              type="hidden"
              name={`expectedUpdatedAt_${index}`}
              value={step.updatedAt}
            />

            <div className="dsh-editor-head">
              <div className="dsh-editor-head-main">
                <span className="dsh-editor-index" aria-hidden>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="dsh-editor-heading">
                  <h3>
                    {value.title.trim() ||
                      step.targetLabel ||
                      `Step ${index + 1}`}
                  </h3>
                  <p className="dsh-editor-target">
                    <span>{step.targetLabel || "Target element"}</span>
                    <code className="dsh-editor-route">
                      {step.routePattern}
                    </code>
                  </p>
                </div>
                {dirty ? (
                  <span className="dsh-chip is-amber">Unsaved</span>
                ) : null}
              </div>

              <div className="dsh-editor-actions">
                <button
                  type="button"
                  disabled={isFirst || blocked}
                  aria-label="Move step up"
                  title={
                    dirtyCount > 0
                      ? "Save or discard your edits before reordering"
                      : "Move step up"
                  }
                  className="dsh-icon-btn"
                  onClick={() => runMove(step, "up")}
                >
                  {pendingAction ? (
                    <LoaderCircle className="dsh-spin" aria-hidden />
                  ) : (
                    <ArrowUp aria-hidden />
                  )}
                </button>
                <button
                  type="button"
                  disabled={isLast || blocked}
                  aria-label="Move step down"
                  title={
                    dirtyCount > 0
                      ? "Save or discard your edits before reordering"
                      : "Move step down"
                  }
                  className="dsh-icon-btn"
                  onClick={() => runMove(step, "down")}
                >
                  {pendingAction ? (
                    <LoaderCircle className="dsh-spin" aria-hidden />
                  ) : (
                    <ArrowDown aria-hidden />
                  )}
                </button>
              </div>
            </div>

            <div className="dsh-editor-body">
              <label className="dsh-field" htmlFor={`${fieldId}-title`}>
                <span className="dsh-label">Title</span>
                <input
                  id={`${fieldId}-title`}
                  name={`title_${index}`}
                  value={value.title}
                  onChange={(event) =>
                    update(index, { title: event.target.value })
                  }
                  maxLength={120}
                  placeholder={
                    step.targetLabel || "What should the visitor notice?"
                  }
                  className="dsh-input"
                  autoComplete="off"
                />
              </label>

              <label className="dsh-field" htmlFor={`${fieldId}-body`}>
                <span className="dsh-label">Message</span>
                <textarea
                  id={`${fieldId}-body`}
                  name={`body_${index}`}
                  value={value.body}
                  onChange={(event) =>
                    update(index, { body: event.target.value })
                  }
                  maxLength={600}
                  rows={3}
                  placeholder="Explain the action in one or two short sentences."
                  className="dsh-textarea"
                />
              </label>

              <div className="dsh-editor-row">
                <label className="dsh-field" htmlFor={`${fieldId}-placement`}>
                  <span className="dsh-label">Placement</span>
                  <select
                    id={`${fieldId}-placement`}
                    name={`placement_${index}`}
                    value={value.placement}
                    onChange={(event) =>
                      update(index, { placement: event.target.value })
                    }
                    className="dsh-select"
                  >
                    {placements.map((placement) => (
                      <option key={placement.value} value={placement.value}>
                        {placement.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="dsh-editor-save">
                  <input
                    type="hidden"
                    name={`showProgress_${index}`}
                    value="false"
                  />
                  <label className="dsh-check" style={{ marginRight: "auto" }}>
                    <input
                      type="checkbox"
                      name={`showProgress_${index}`}
                      value="true"
                      checked={value.showProgress}
                      onChange={(event) =>
                        update(index, { showProgress: event.target.checked })
                      }
                    />
                    Show progress
                  </label>
                </div>
              </div>

              <div className="dsh-rules">
                <label className="dsh-field" htmlFor={`${fieldId}-completion`}>
                  <span className="dsh-label">Completes when</span>
                  <select
                    id={`${fieldId}-completion`}
                    name={`completionType_${index}`}
                    value={value.completionType}
                    onChange={(event) =>
                      update(index, {
                        completionType: event.target.value,
                      })
                    }
                    className="dsh-select"
                  >
                    <option value="button">The visitor clicks Next</option>
                    <option
                      value="target_click"
                      disabled={!step.targetSelector}
                    >
                      The highlighted element is clicked
                    </option>
                    <option value="event">Your app sends an event</option>
                    <option value="route_reached">The visitor reaches a page</option>
                  </select>
                </label>

                {value.completionType === "event" ? (
                  <label className="dsh-field" htmlFor={`${fieldId}-event`}>
                    <span className="dsh-label">Event name</span>
                    <input
                      id={`${fieldId}-event`}
                      name={`completionEvent_${index}`}
                      value={value.completionEvent}
                      onChange={(event) =>
                        update(index, {
                          completionEvent: event.target.value,
                        })
                      }
                      maxLength={120}
                      placeholder="project_created"
                      className="dsh-input dsh-input-mono"
                      autoComplete="off"
                    />
                  </label>
                ) : null}

                {value.completionType === "route_reached" ? (
                  <label className="dsh-field" htmlFor={`${fieldId}-route`}>
                    <span className="dsh-label">Completion route</span>
                    <input
                      id={`${fieldId}-route`}
                      name={`completionRoute_${index}`}
                      value={value.completionRoute}
                      onChange={(event) =>
                        update(index, {
                          completionRoute: event.target.value,
                        })
                      }
                      maxLength={2048}
                      placeholder="/projects/new"
                      className="dsh-input dsh-input-mono"
                      autoComplete="off"
                    />
                  </label>
                ) : null}

                <p className="dsh-rules-note">
                  {value.completionType === "button"
                    ? "Waits for the visitor to click Next, so they move at their own pace."
                    : value.completionType === "target_click"
                      ? "Completes when the visitor clicks the highlighted element."
                      : value.completionType === "event"
                        ? "Completes when your app sends this event."
                        : "Completes when the visitor lands on this page path."}
                </p>
              </div>
            </div>

            <div className="dsh-editor-foot">
              <div className="dsh-editor-summary">
                <span className="dsh-editor-target-name">
                  {step.targetLabel || "Element"}
                </span>
                <span className="dsh-editor-meta">
                  {step.type === "welcome_modal" ? "Welcome modal" : "Spotlight"}
                  {" · "}
                  {completionLabel(value)}
                </span>
              </div>

              {step.targetSelector || step.health ? (
                <details className="dsh-editor-tech">
                  <summary>Element details</summary>
                  <div className="dsh-editor-tech-body">
                    {step.targetSelector ? (
                      <code>{step.targetSelector}</code>
                    ) : null}
                    {step.health ? (
                      <span>{healthLabel(step.health)}</span>
                    ) : null}
                  </div>
                </details>
              ) : null}
            </div>

            <details className="dsh-editor-delete">
              <summary>
                <Trash2 aria-hidden />
                Delete step
              </summary>
              <div className="dsh-editor-delete-body">
                <p>
                  Removes this step from the draft. A published tour keeps its
                  last published version.
                </p>
                <button
                  type="button"
                  className="dsh-btn dsh-btn-danger dsh-btn-xs"
                  disabled={blocked}
                  title={
                    dirtyCount > 0
                      ? "Save or discard your edits before deleting"
                      : undefined
                  }
                  onClick={() => runDelete(step)}
                >
                  {pendingAction ? (
                    <LoaderCircle className="dsh-spin" aria-hidden />
                  ) : (
                    <Trash2 aria-hidden />
                  )}
                  Delete
                </button>
              </div>
            </details>
          </article>
        );
      })}

      <div className="dsh-save-dock" data-dirty={dirtyCount > 0 ? "true" : "false"}>
        <div className="dsh-save-dock-copy" aria-live="polite">
          <span className="dsh-save-dock-title">
            {dirtyCount === 0
              ? "All changes saved"
              : `${dirtyCount} unsaved step${dirtyCount === 1 ? "" : "s"}`}
          </span>
          <span className="dsh-save-dock-note">
            {dirtyCount === 0
              ? "Draft edits stay separate from the live tour until you publish."
              : "Save all steps together, then publish when the draft looks right."}
          </span>
        </div>

        {dirtyCount > 0 ? (
          <button
            type="button"
            className="dsh-btn dsh-btn-light dsh-btn-sm"
            onClick={discard}
            disabled={pendingAction}
          >
            Discard
          </button>
        ) : null}

        <SubmitButton
          className="dsh-btn dsh-btn-dark dsh-btn-sm"
          icon={<Save aria-hidden />}
          pendingLabel="Saving all…"
          disabled={dirtyCount === 0}
        >
          Save all changes
        </SubmitButton>
      </div>
    </form>
  );
}
