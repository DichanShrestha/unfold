import {
  describeTargetElement,
  suggestedStepTitle,
  targetElementSchema,
  type PickerStepSummary,
  type TargetElement,
} from "@onboarding/schemas";

/** Safely reads the element metadata captured by the picker. */
export function readTargetElement(value: unknown): TargetElement | null {
  const metadata =
    typeof value === "object" && value !== null
      ? (value as { element?: unknown })
      : null;
  const parsed = targetElementSchema.safeParse(metadata?.element);

  return parsed.success ? parsed.data : null;
}

/** Which picker session created this draft step, if it came from the picker. */
export function readPickerSessionId(value: unknown): string | null {
  if (typeof value !== "object" || value === null) return null;
  const id = (value as { pickerSessionId?: unknown }).pickerSessionId;
  return typeof id === "string" && id.length > 0 ? id : null;
}

export function targetLabelForMetadata(value: unknown): string {
  return describeTargetElement(readTargetElement(value) ?? undefined);
}

export function stepTitleForMetadata(value: unknown): string {
  return suggestedStepTitle(readTargetElement(value) ?? undefined);
}

/**
 * One compact step description used by the picker tray and API responses.
 * Session-created steps are flagged removable so the picker can offer Undo.
 */
export function summarizeFlowStep(
  step: {
    id: string;
    position: number;
    label?: string | null;
    title: string | null;
    routePattern: string;
    targetSelector: string | null;
    targetMetadata: unknown;
  },
  sessionId?: string,
): PickerStepSummary {
  const element = readTargetElement(step.targetMetadata) ?? undefined;
  const label = describeTargetElement(element);
  const pickerSessionId = readPickerSessionId(step.targetMetadata);

  return {
    id: step.id,
    position: step.position,
    title:
      step.label?.trim() ||
      step.title?.trim() ||
      suggestedStepTitle(element) ||
      `Step ${step.position + 1}`,
    ...(label ? { label } : {}),
    route: step.routePattern,
    selector: step.targetSelector ?? "",
    ...(element ? { element } : {}),
    ...(sessionId && pickerSessionId === sessionId
      ? { removable: true }
      : {}),
  };
}
