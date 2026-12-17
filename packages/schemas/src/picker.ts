import { z } from "zod";
import {
  selectorCandidateSchema,
  selectorHealthSchema,
  targetElementSchema,
} from "./flow";

/**
 * The picker is SDK-only: it is loaded inside the customer's own application
 * and talks to the dashboard window that opened it. There is no browser
 * extension in the initial product.
 *
 * Security model:
 * - The dashboard opens the app with a short-lived `sessionId` scoped to one
 *   draft flow; it can append several steps while active.
 * - The picker only posts to the exact dashboard origin it was launched with.
 * - The dashboard validates `event.origin`, the message schema, and the
 *   session before accepting a selection.
 * - The selection is persisted through the dashboard's authenticated API, not
 *   by the picker itself.
 */
export const pickerLaunchParamsSchema = z.object({
  sessionId: z.string().min(16).max(128),
  projectKey: z.string().min(1).max(128),
  /** Absolute origin of the dashboard window that will receive messages. */
  dashboardOrigin: z.url(),
});
export type PickerLaunchParams = z.infer<typeof pickerLaunchParamsSchema>;

export const pickerSelectionSchema = z.object({
  route: z.string().min(1).max(2048),
  selector: z.string().min(1).max(4096),
  candidates: z.array(selectorCandidateSchema).max(10).default([]),
  health: selectorHealthSchema,
  element: targetElementSchema,
  pageTitle: z.string().max(300).optional(),
  pickedAt: z.iso.datetime(),
});
export type PickerSelection = z.infer<typeof pickerSelectionSchema>;

/** A compact view of a draft step returned to the picker and dashboard. */
export const pickerStepSummarySchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  title: z.string(),
  label: z.string().optional(),
  route: z.string(),
  selector: z.string(),
  element: targetElementSchema.optional(),
  /** True for picks created during the current picker session. */
  removable: z.boolean().optional(),
});
export type PickerStepSummary = z.infer<typeof pickerStepSummarySchema>;

const pickerMessageBaseShape = {
  sessionId: z.string().min(16).max(128),
};

export const pickerMessageSchema = z.discriminatedUnion("type", [
  z.object({
    ...pickerMessageBaseShape,
    type: z.literal("picker:ready"),
    origin: z.url(),
    pathname: z.string().max(2048),
  }),
  z.object({
    ...pickerMessageBaseShape,
    type: z.literal("picker:selected"),
    selection: pickerSelectionSchema,
  }),
  z.object({
    ...pickerMessageBaseShape,
    type: z.literal("picker:cancelled"),
  }),
  z.object({
    ...pickerMessageBaseShape,
    type: z.literal("picker:error"),
    message: z.string().max(500),
  }),
]);
export type PickerMessage = z.infer<typeof pickerMessageSchema>;

export const PICKER_QUERY_PARAM = "onboarding_picker" as const;

/**
 * Attributes we recommend customers add to elements they expect to target.
 * They are checked before test IDs, semantic attributes, and DOM position.
 */
export const RECOMMENDED_TARGET_ATTRIBUTES = [
  "data-onboard",
  "data-tour",
  "data-testid",
  "data-test",
  "data-cy",
  "data-qa",
] as const;
