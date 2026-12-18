"use client";

import { Fragment, useMemo, useState, useTransition } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  GripVertical,
  LoaderCircle,
  Save,
  Trash2,
} from "lucide-react";
import { SubmitButton } from "@/components/app/feedback";
import { deleteStep, saveAllSteps } from "./actions";

export type EditorStep = {
  id: string;
  position: number;
  type: string;
  /** Internal outline name written by the customer. Never shown to visitors. */
  label: string;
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
  label: string;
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
    label: step.label,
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
    a.label === b.label &&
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

function stepName(
  step: EditorStep | undefined,
  value: StepValues | undefined,
  index: number,
): string {
  if (!step) return `Step ${index + 1}`;
  const current = value ?? valuesFor(step);
  return (
    current.label.trim() ||
    current.title.trim() ||
    step.targetLabel ||
    `Step ${index + 1}`
  );
}

function SortableOutlineRow({
  step,
  index,
  total,
  name,
  selected,
  dirty,
  pending,
  onSelect,
  onMove,
}: {
  step: EditorStep;
  index: number;
  total: number;
  name: string;
  selected: boolean;
  dirty: boolean;
  pending: boolean;
  onSelect: (id: string) => void;
  onMove: (id: string, direction: "up" | "down") => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: step.id, disabled: pending });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`dsh-outline-item${selected ? " is-selected" : ""}${
        isDragging ? " is-dragging" : ""
      }`}
      data-dirty={dirty ? "true" : undefined}
    >
      <div className="dsh-outline-row">
        <button
          type="button"
          className="dsh-drag-handle"
          {...attributes}
          {...(listeners ?? {})}
          aria-label={`Reorder step ${index + 1}: ${name}`}
          title="Drag to reorder, or press Space then use the arrow keys"
          disabled={pending}
        >
          <GripVertical aria-hidden />
        </button>

        <span className="dsh-outline-num" aria-hidden>
          {String(index + 1).padStart(2, "0")}
        </span>

        <button
          type="button"
          className="dsh-outline-select"
          onClick={() => onSelect(step.id)}
          aria-current={selected ? "step" : undefined}
        >
          <span className="dsh-outline-name">
            <span className="dsh-outline-name-text">{name}</span>
            {dirty ? (
              <span
                className="dsh-outline-dot"
                role="img"
                aria-label="Unsaved changes"
                title="Unsaved changes"
              />
            ) : null}
          </span>
          <span className="dsh-outline-meta">
            {step.health && step.health !== "stable" ? (
              <CircleAlert
                aria-label={healthLabel(step.health)}
                className="dsh-outline-warn"
              />
            ) : null}
            <span className="dsh-outline-target">
              {step.targetLabel || "Element"}
            </span>
            <code>{step.routePattern}</code>
          </span>
        </button>

        <div className="dsh-outline-move">
          <button
            type="button"
            aria-label={`Move step ${index + 1} up`}
            title="Move up"
            disabled={index === 0 || pending}
            onClick={() => onMove(step.id, "up")}
          >
            <ArrowUp aria-hidden />
          </button>
          <button
            type="button"
            aria-label={`Move step ${index + 1} down`}
            title="Move down"
            disabled={index === total - 1 || pending}
            onClick={() => onMove(step.id, "down")}
          >
            <ArrowDown aria-hidden />
          </button>
        </div>
      </div>
    </li>
  );
}

/**
 * Two-panel tour editor.
 *
 * The left rail is the outline: every step at a glance, in the exact order the
 * visitor will see it, with drag-and-drop (plus keyboard dragging and visible
 * up/down buttons) and internal labels. The right panel edits only the selected
 * step, so a long tour never turns into a wall of forms. Everything, including
 * a reorder, saves together in one transaction.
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
  const [initialOrder] = useState(() => steps.map((step) => step.id));
  const [order, setOrder] = useState(() => steps.map((step) => step.id));
  const [selectedId, setSelectedId] = useState<string | null>(
    () => steps[0]?.id ?? null,
  );
  const [announcement, setAnnouncement] = useState("");
  const [pendingAction, startAction] = useTransition();

  const stepById = useMemo(
    () => new Map(steps.map((step) => [step.id, step])),
    [steps],
  );
  const [baseline] = useState<Record<string, StepValues>>(() =>
    Object.fromEntries(steps.map((step) => [step.id, valuesFor(step)])),
  );
  const [valuesById, setValuesById] = useState<Record<string, StepValues>>(
    () => Object.fromEntries(steps.map((step) => [step.id, valuesFor(step)])),
  );

  const sensors = useSensors(
    useSensor(PointerSensor, {
      // A short movement threshold keeps clicking the handle from starting a
      // drag and makes the handle feel deliberate.
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const dirtyIds = order.filter((id) => {
    const value = valuesById[id];
    const original = baseline[id];
    return Boolean(value && original && !valuesMatch(value, original));
  });
  const dirtySet = new Set(dirtyIds);
  const dirtyCount = dirtyIds.length;
  const orderDirty = order.some((id, index) => id !== initialOrder[index]);
  const hasChanges = dirtyCount > 0 || orderDirty;
  const pending = pendingAction;
  // Deleting triggers its own server action and reload, so only allow it on a
  // clean editor; otherwise a drag or edit in progress would be lost.
  const deleteBlocked = pending || hasChanges;

  const currentId =
    selectedId && stepById.has(selectedId) ? selectedId : order[0]!;
  const selectedIndex = Math.max(0, order.indexOf(currentId));
  const selectedStep = stepById.get(currentId)!;
  const value = valuesById[currentId] ?? valuesFor(selectedStep);
  const selectedDirty = dirtySet.has(currentId);
  const selectedName = stepName(selectedStep, value, selectedIndex);

  function update(stepId: string, patch: Partial<StepValues>) {
    setValuesById((current) => ({
      ...current,
      [stepId]: { ...(current[stepId] ?? valuesFor(stepById.get(stepId)!)), ...patch },
    }));
  }

  function nameFor(stepId: string): string {
    const step = stepById.get(stepId);
    const index = Math.max(0, order.indexOf(stepId));
    return stepName(step, valuesById[stepId], index);
  }

  function selectStep(stepId: string) {
    setSelectedId(stepId);
  }

  function moveBy(stepId: string, direction: "up" | "down") {
    const from = order.indexOf(stepId);
    const to = direction === "up" ? from - 1 : from + 1;

    if (from < 0 || to < 0 || to >= order.length) {
      return;
    }

    setOrder((current) => arrayMove(current, from, to));
    setSelectedId(stepId);
    setAnnouncement(
      `Moved ${nameFor(stepId)} to position ${to + 1} of ${order.length}.`,
    );
  }

  function handleDragStart(event: DragStartEvent) {
    const id = String(event.active.id);
    setSelectedId(id);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    const from = order.indexOf(String(active.id));
    const to = order.indexOf(String(over.id));

    if (from < 0 || to < 0) {
      return;
    }

    setOrder((current) => arrayMove(current, from, to));
    setSelectedId(String(active.id));
  }

  function discardEdits() {
    setValuesById(
      Object.fromEntries(
        Object.entries(baseline).map(([id, original]) => [
          id,
          { ...original },
        ]),
      ),
    );
  }

  function undoOrder() {
    setOrder(initialOrder);
    setAnnouncement("Step order restored.");
  }

  function runDelete(step: EditorStep) {
    if (deleteBlocked) {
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

  const previewTitle =
    value.title.trim() ||
    value.label.trim() ||
    selectedStep.targetLabel ||
    "Your step title";
  const previewBody =
    value.body.trim() || "Add a short message to explain this step.";

  return (
    <form action={saveAllSteps} className="dsh-tour-editor-form">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="flowId" value={flowId} />
      <input type="hidden" name="stepCount" value={order.length} />

      {order.map((id, index) => {
        const step = stepById.get(id)!;

        return (
          <Fragment key={id}>
            <input type="hidden" name={`stepId_${index}`} value={id} />
            <input
              type="hidden"
              name={`expectedUpdatedAt_${index}`}
              value={step.updatedAt}
            />
          </Fragment>
        );
      })}

      {/* Only the selected step's fields are mounted, so mirror every other
          step's current values into the form. Without these, saving one step
          would submit empty strings for all the others. */}
      {order.map((id) => {
        if (id === currentId) {
          return null;
        }

        const stepValue = valuesById[id]!;

        return (
          <Fragment key={`values-${id}`}>
            <input type="hidden" name={`label_${id}`} value={stepValue.label} />
            <input type="hidden" name={`title_${id}`} value={stepValue.title} />
            <input type="hidden" name={`body_${id}`} value={stepValue.body} />
            <input
              type="hidden"
              name={`placement_${id}`}
              value={stepValue.placement}
            />
            <input
              type="hidden"
              name={`showProgress_${id}`}
              value="false"
            />
            {stepValue.showProgress ? (
              <input
                type="hidden"
                name={`showProgress_${id}`}
                value="true"
              />
            ) : null}
            <input
              type="hidden"
              name={`completionType_${id}`}
              value={stepValue.completionType}
            />
            <input
              type="hidden"
              name={`completionEvent_${id}`}
              value={stepValue.completionEvent}
            />
            <input
              type="hidden"
              name={`completionRoute_${id}`}
              value={stepValue.completionRoute}
            />
          </Fragment>
        );
      })}

      <span className="dsh-sr-only" role="status" aria-live="polite">
        {announcement}
      </span>

      <div className="dsh-tour-editor">
        <aside className="dsh-outline" aria-label="Tour outline">
          <div className="dsh-outline-head">
            <div>
              <p className="dsh-outline-eyebrow">Tour outline</p>
              <h3 className="dsh-outline-title">Visitor order</h3>
            </div>
            <span className="dsh-chip is-quiet">
              {order.length} step{order.length === 1 ? "" : "s"}
            </span>
          </div>

          <p className="dsh-outline-hint">
            Drag the handle to reorder. Select a step to edit its content.
          </p>

          <DndContext
            id="tour-step-outline"
            sensors={sensors}
            collisionDetection={closestCenter}
            accessibility={{
              screenReaderInstructions: {
                draggable:
                  "Press Space to pick up a step. Use the up and down arrow keys to move it, then press Space to drop it. Press Escape to cancel. The Move up and Move down buttons also reorder steps.",
              },
              announcements: {
                onDragStart({ active }) {
                  const id = String(active.id);
                  return `Picked up ${nameFor(id)} at position ${
                    order.indexOf(id) + 1
                  } of ${order.length}.`;
                },
                onDragOver({ active, over }) {
                  if (!over || active.id === over.id) {
                    return "";
                  }
                  const overIndex = order.indexOf(String(over.id));
                  return `Moving ${nameFor(
                    String(active.id),
                  )}. Position ${overIndex + 1} of ${order.length}.`;
                },
                onDragEnd({ active, over }) {
                  const id = String(active.id);
                  const overIndex = over
                    ? order.indexOf(String(over.id))
                    : order.indexOf(id);
                  return `Dropped ${nameFor(id)} at position ${
                    overIndex + 1
                  } of ${order.length}.`;
                },
                onDragCancel({ active }) {
                  const id = String(active.id);
                  return `Cancelled. ${nameFor(id)} stayed at position ${
                    order.indexOf(id) + 1
                  } of ${order.length}.`;
                },
              },
            }}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              id="tour-step-outline"
              items={order}
              strategy={verticalListSortingStrategy}
            >
              <ol className="dsh-outline-list">
                {order.map((id, index) => {
                  const step = stepById.get(id)!;

                  return (
                    <SortableOutlineRow
                      key={id}
                      step={step}
                      index={index}
                      total={order.length}
                      name={stepName(step, valuesById[id], index)}
                      selected={id === currentId}
                      dirty={dirtySet.has(id)}
                      pending={pending}
                      onSelect={selectStep}
                      onMove={moveBy}
                    />
                  );
                })}
              </ol>
            </SortableContext>
          </DndContext>

          {orderDirty ? (
            <button
              type="button"
              className="dsh-outline-undo"
              onClick={undoOrder}
              disabled={pending}
            >
              Undo reorder
            </button>
          ) : (
            <p className="dsh-outline-foot">
              New picks from the picker appear at the end of this list.
            </p>
          )}
        </aside>

        <section
          className="dsh-step-panel"
          aria-label={`Edit step ${selectedIndex + 1}: ${selectedName}`}
        >
          <header className="dsh-step-panel-head">
            <div className="dsh-step-panel-head-main">
              <p className="dsh-step-panel-eyebrow">
                Step {selectedIndex + 1} of {order.length}
              </p>
              <h3 className="dsh-step-panel-title">{selectedName}</h3>
              <p className="dsh-step-panel-target">
                <span className="dsh-target-pill">
                  {selectedStep.targetLabel || "Element"}
                </span>
                <code>{selectedStep.routePattern}</code>
              </p>
            </div>

            <div className="dsh-step-panel-status">
              {selectedDirty ? (
                <span className="dsh-chip is-amber">Unsaved changes</span>
              ) : null}
              <span className="dsh-chip is-quiet">
                {selectedStep.type === "welcome_modal"
                  ? "Welcome modal"
                  : "Spotlight"}
              </span>
            </div>
          </header>

          <div className="dsh-step-panel-body">
            <div className="dsh-panel-section">
              <p className="dsh-panel-section-title">Outline label</p>

              <label
                className="dsh-field dsh-label-field"
                htmlFor={`${currentId}-label`}
              >
                <span className="dsh-label">
                  Step label
                  <span className="dsh-label-tag">Only your team sees this</span>
                </span>
                <input
                  id={`${currentId}-label`}
                  name={`label_${currentId}`}
                  value={value.label}
                  onChange={(event) =>
                    update(currentId, { label: event.target.value })
                  }
                  maxLength={80}
                  placeholder={
                    selectedStep.targetLabel || "e.g. Create your first project"
                  }
                  className="dsh-input"
                  autoComplete="off"
                />
                <span className="dsh-field-hint">
                  Give this step a name you will recognize in the outline and
                  Tours list. Visitors only see the title and message below.
                </span>
              </label>
            </div>

            <div className="dsh-panel-section">
              <p className="dsh-panel-section-title">What visitors see</p>

              <label
                className="dsh-field"
                htmlFor={`${currentId}-title`}
              >
                <span className="dsh-label">Title</span>
                <input
                  id={`${currentId}-title`}
                  name={`title_${currentId}`}
                  value={value.title}
                  onChange={(event) =>
                    update(currentId, { title: event.target.value })
                  }
                  maxLength={120}
                  placeholder={
                    selectedStep.targetLabel || "What should the visitor notice?"
                  }
                  className="dsh-input"
                  autoComplete="off"
                />
                <span className="dsh-field-hint">
                  Shown as the tooltip heading.
                </span>
              </label>

              <label
                className="dsh-field"
                htmlFor={`${currentId}-body`}
              >
                <span className="dsh-label">Message</span>
                <textarea
                  id={`${currentId}-body`}
                  name={`body_${currentId}`}
                  value={value.body}
                  onChange={(event) =>
                    update(currentId, { body: event.target.value })
                  }
                  maxLength={600}
                  rows={3}
                  placeholder="Explain the action in one or two short sentences."
                  className="dsh-textarea"
                />
                <span className="dsh-field-hint">
                  One or two short sentences that add context beyond the UI.
                </span>
              </label>

              <div className="dsh-step-preview" aria-label="Tooltip preview">
                <div className="dsh-step-preview-top">
                  <span className="dsh-step-preview-kicker">
                    Tooltip preview
                  </span>
                  {value.showProgress ? (
                    <span
                      className="dsh-step-preview-progress"
                      aria-hidden
                    >
                      {order.map((id, index) => (
                        <span
                          key={id}
                          className={
                            index <= selectedIndex ? "is-on" : undefined
                          }
                        />
                      ))}
                    </span>
                  ) : null}
                </div>
                <p className="dsh-step-preview-title">{previewTitle}</p>
                <p className="dsh-step-preview-body">{previewBody}</p>
                <div className="dsh-step-preview-foot">
                  <span className="dsh-step-preview-rule">
                    {completionLabel(value)}
                  </span>
                  <span className="dsh-step-preview-next" aria-hidden>
                    {selectedIndex === order.length - 1 ? "Finish" : "Next"}
                  </span>
                </div>
              </div>
            </div>

            <div className="dsh-panel-section">
              <p className="dsh-panel-section-title">Behavior</p>

              <div className="dsh-editor-row">
                <label
                  className="dsh-field"
                  htmlFor={`${currentId}-placement`}
                >
                  <span className="dsh-label">Placement</span>
                  <select
                    id={`${currentId}-placement`}
                    name={`placement_${currentId}`}
                    value={value.placement}
                    onChange={(event) =>
                      update(currentId, { placement: event.target.value })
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
                    name={`showProgress_${currentId}`}
                    value="false"
                  />
                  <label className="dsh-check">
                    <input
                      type="checkbox"
                      name={`showProgress_${currentId}`}
                      value="true"
                      checked={value.showProgress}
                      onChange={(event) =>
                        update(currentId, {
                          showProgress: event.target.checked,
                        })
                      }
                    />
                    Show progress
                  </label>
                </div>
              </div>

              <div className="dsh-rules">
                <label
                  className="dsh-field"
                  htmlFor={`${currentId}-completion`}
                >
                  <span className="dsh-label">Completes when</span>
                  <select
                    id={`${currentId}-completion`}
                    name={`completionType_${currentId}`}
                    value={value.completionType}
                    onChange={(event) =>
                      update(currentId, {
                        completionType: event.target.value,
                      })
                    }
                    className="dsh-select"
                  >
                    <option value="button">The visitor clicks Next</option>
                    <option
                      value="target_click"
                      disabled={!selectedStep.targetSelector}
                    >
                      The highlighted element is clicked
                    </option>
                    <option value="event">Your app sends an event</option>
                    <option value="route_reached">
                      The visitor reaches a page
                    </option>
                  </select>
                </label>

                {value.completionType === "event" ? (
                  <label
                    className="dsh-field"
                    htmlFor={`${currentId}-event`}
                  >
                    <span className="dsh-label">Event name</span>
                    <input
                      id={`${currentId}-event`}
                      name={`completionEvent_${currentId}`}
                      value={value.completionEvent}
                      onChange={(event) =>
                        update(currentId, {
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
                  <label
                    className="dsh-field"
                    htmlFor={`${currentId}-route`}
                  >
                    <span className="dsh-label">Completion route</span>
                    <input
                      id={`${currentId}-route`}
                      name={`completionRoute_${currentId}`}
                      value={value.completionRoute}
                      onChange={(event) =>
                        update(currentId, {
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

            <div className="dsh-panel-section">
              <p className="dsh-panel-section-title">Element</p>

              <div className="dsh-step-element">
                <div className="dsh-step-element-main">
                  <span className="dsh-step-element-name">
                    {selectedStep.targetLabel || "Element"}
                  </span>
                  <code>{selectedStep.routePattern}</code>
                </div>
                {selectedStep.targetSelector || selectedStep.health ? (
                  <details className="dsh-step-tech">
                    <summary>Element details</summary>
                    <div className="dsh-step-tech-body">
                      {selectedStep.health ? (
                        <span>{healthLabel(selectedStep.health)}</span>
                      ) : null}
                      {selectedStep.targetSelector ? (
                        <code>{selectedStep.targetSelector}</code>
                      ) : null}
                    </div>
                  </details>
                ) : null}
              </div>
            </div>
          </div>

          <div className="dsh-step-panel-foot">
            <div className="dsh-step-nav">
              <button
                type="button"
                className="dsh-btn dsh-btn-light dsh-btn-xs"
                disabled={selectedIndex === 0}
                onClick={() => selectStep(order[selectedIndex - 1]!)}
              >
                <ChevronLeft aria-hidden />
                Previous step
              </button>
              <button
                type="button"
                className="dsh-btn dsh-btn-light dsh-btn-xs"
                disabled={selectedIndex === order.length - 1}
                onClick={() => selectStep(order[selectedIndex + 1]!)}
              >
                Next step
                <ChevronRight aria-hidden />
              </button>
            </div>
            <span className="dsh-step-panel-count" aria-hidden>
              {String(selectedIndex + 1).padStart(2, "0")} /{" "}
              {String(order.length).padStart(2, "0")}
            </span>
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
                disabled={deleteBlocked}
                title={
                  hasChanges
                    ? "Save or discard your changes before deleting"
                    : undefined
                }
                onClick={() => runDelete(selectedStep)}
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
        </section>
      </div>

      <div
        className="dsh-save-dock"
        data-dirty={hasChanges ? "true" : "false"}
      >
        <div className="dsh-save-dock-copy" aria-live="polite">
          <span className="dsh-save-dock-title">
            {dirtyCount === 0 && !orderDirty
              ? "All changes saved"
              : orderDirty && dirtyCount > 0
                ? `${dirtyCount} edited step${
                    dirtyCount === 1 ? "" : "s"
                  } and a new order`
                : orderDirty
                  ? "Step order changed"
                  : `${dirtyCount} unsaved step${
                      dirtyCount === 1 ? "" : "s"
                    }`}
          </span>
          <span className="dsh-save-dock-note">
            {!hasChanges
              ? "Select a step to edit it, or drag to reorder. Draft edits stay separate from the live tour until you publish."
              : orderDirty && dirtyCount > 0
                ? "Save the edits and the new order together."
                : orderDirty
                  ? "Save to apply the new order to this draft."
                  : "Save all changes together, then publish when the draft looks right."}
          </span>
        </div>

        {orderDirty ? (
          <button
            type="button"
            className="dsh-btn dsh-btn-light dsh-btn-sm"
            onClick={undoOrder}
            disabled={pending}
          >
            Undo reorder
          </button>
        ) : null}

        {dirtyCount > 0 ? (
          <button
            type="button"
            className="dsh-btn dsh-btn-light dsh-btn-sm"
            onClick={discardEdits}
            disabled={pending}
          >
            Discard edits
          </button>
        ) : null}

        <SubmitButton
          className="dsh-btn dsh-btn-dark dsh-btn-sm"
          icon={<Save aria-hidden />}
          pendingLabel="Saving changes…"
          disabled={!hasChanges || pending}
        >
          Save changes
        </SubmitButton>
      </div>
    </form>
  );
}
