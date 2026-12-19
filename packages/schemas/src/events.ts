import { z } from "zod";
import { startSourceSchema } from "./catalog";
import { publishedFlowDefinitionSchema } from "./flow";

export const runtimeEventNameSchema = z.enum([
  "flow_eligible",
  "flow_started",
  "step_viewed",
  "step_completed",
  "step_skipped",
  "step_dismissed",
  "flow_completed",
  "flow_dismissed",
  "target_found",
  "target_missing",
  "route_transition_started",
  "route_transition_completed",
  "route_transition_failed",
  "flow_paused",
  "flow_resumed",
  "guide_selected",
  "identity_created",
  "identity_identified",
  "identity_reset",
  "activation",
]);
export type RuntimeEventName = z.infer<typeof runtimeEventNameSchema>;

/**
 * Event payloads are intentionally narrow. The runtime must never send DOM
 * snapshots, form values, or arbitrary page content.
 */
export const runtimeEventSchema = z.object({
  name: runtimeEventNameSchema,
  projectKey: z.string().min(1),
  environment: z.string().min(1),
  flowId: z.string().optional(),
  flowVersion: z.number().int().positive().optional(),
  stepId: z.string().optional(),
  userId: z.string().optional(),
  route: z.string().max(2048).optional(),
  occurredAt: z.iso.datetime(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type RuntimeEvent = z.infer<typeof runtimeEventSchema>;

/**
 * Persisted between route changes and full page loads. `expiresAt` prevents a
 * stale walkthrough from resuming days later; `lastRoute` lets the runtime
 * distinguish a forward journey from an accidental browser-back replay.
 *
 * Browser history navigation PAUSES a run. It never replays completed steps:
 * `stepId` and `completedStepIds` are preserved, `status` becomes `paused`,
 * and only an explicit resume (or a tour-initiated navigation) continues.
 */
export const flowRunStateSchema = z.object({
  runId: z.string().min(1),
  flowId: z.string().min(1),
  flowVersion: z.number().int().positive(),
  userId: z.string().min(1),
  origin: z.url(),
  stepId: z.string().min(1),
  completedStepIds: z.array(z.string().min(1)).default([]),
  status: z.enum(["active", "paused", "completed"]).default("active"),
  /**
   * How this run was started, kept with the run state so attribution survives
   * a full page load. Older stored states omit it and are treated as automatic.
   */
  startSource: startSourceSchema.optional(),
  pausedReason: z.enum(["browser_history", "user", "target_missing"]).optional(),
  pausedAt: z.iso.datetime().optional(),
  completedAt: z.iso.datetime().optional(),
  startedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  lastRoute: z.string().min(1).max(2048),
});
export type FlowRunState = z.infer<typeof flowRunStateSchema>;

/**
 * What the runtime asks the delivery API for. Project keys are public and
 * scoped to one environment; they are not secrets.
 */
export const runtimeBootstrapSchema = z.object({
  projectKey: z.string().min(1),
  environment: z.string().min(1).default("production"),
});
export type RuntimeBootstrap = z.infer<typeof runtimeBootstrapSchema>;

export const publishedFlowsResponseSchema = z.object({
  projectKey: z.string().min(1),
  environment: z.string().min(1),
  fetchedAt: z.iso.datetime(),
  /**
   * Present only when delivery is deliberately empty: a workspace without an
   * active plan, or one that has reached the plan's monthly active-user limit.
   * The runtime reports it in the console so an empty tour list is explained
   * rather than mysterious.
   */
  paused: z.enum(["billing", "usage"]).optional(),
  flows: z.array(publishedFlowDefinitionSchema),
});
export type PublishedFlowsResponse = z.infer<
  typeof publishedFlowsResponseSchema
>;

/**
 * The draft preview endpoint answers with one unversioned-flow document. It is
 * deliberately a different shape from delivery so a preview can never be
 * confused with a published response, and `nextVersion` names the version a
 * publish would create without pretending it exists.
 */
export const previewFlowResponseSchema = z.object({
  mode: z.literal("preview"),
  flow: publishedFlowDefinitionSchema,
  nextVersion: z.number().int().positive(),
  expiresAt: z.iso.datetime(),
});
export type PreviewFlowResponse = z.infer<typeof previewFlowResponseSchema>;

/**
 * What the runtime reports back. Events are anonymous, narrow, and carry a
 * client-generated `eventKey` so retries and reloads are idempotent.
 */
export const runtimeAnalyticsEventSchema = z.object({
  eventKey: z.string().min(8).max(200),
  name: runtimeEventNameSchema,
  runId: z.string().min(1).max(200),
  flowId: z.string().min(1).max(200),
  flowVersion: z.number().int().positive(),
  stepId: z.string().min(1).max(200).optional(),
  anonymousId: z.string().min(8).max(200),
  route: z.string().max(2048).optional(),
  /**
   * How the run was started. Optional so older SDKs keep validating; absent
   * means an automatic start, the only behaviour they had.
   */
  source: z.enum(["automatic", "manual", "launcher"]).optional(),
  occurredAt: z.iso.datetime(),
});
export type RuntimeAnalyticsEvent = z.infer<typeof runtimeAnalyticsEventSchema>;

export const ingestRuntimeEventsSchema = z.object({
  projectKey: z.string().min(1).max(200),
  events: z.array(runtimeAnalyticsEventSchema).min(1).max(50),
});
export type IngestRuntimeEventsRequest = z.infer<
  typeof ingestRuntimeEventsSchema
>;

export const ingestRuntimeEventsResultSchema = z.object({
  accepted: z.number().int().nonnegative(),
  duplicates: z.number().int().nonnegative(),
  rejected: z.number().int().nonnegative(),
});
export type IngestRuntimeEventsResult = z.infer<
  typeof ingestRuntimeEventsResultSchema
>;

/**
 * A launcher open is not tied to a flow or a run. Kept separate from runtime
 * analytics so it can never create or inflate a flow funnel row.
 */
export const launcherAnalyticsEventSchema = z.object({
  eventKey: z.string().min(8).max(200),
  name: z.enum(["launcher_opened"]),
  route: z.string().max(2048).optional(),
  occurredAt: z.iso.datetime(),
});
export type LauncherAnalyticsEvent = z.infer<typeof launcherAnalyticsEventSchema>;

export const ingestLauncherEventsSchema = z.object({
  projectKey: z.string().min(1).max(200),
  events: z.array(launcherAnalyticsEventSchema).min(1).max(50),
});
export type IngestLauncherEventsRequest = z.infer<
  typeof ingestLauncherEventsSchema
>;
