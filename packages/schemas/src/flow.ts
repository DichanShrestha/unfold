import { z } from "zod";

/**
 * Bumped whenever the persisted shape of a published flow changes in a way
 * that older runtimes cannot read. The runtime must refuse definitions with a
 * newer schema version instead of guessing.
 */
export const SCHEMA_VERSION = 1 as const;

export const stepTypeSchema = z.enum(["welcome_modal", "spotlight_tooltip"]);
export type StepType = z.infer<typeof stepTypeSchema>;

export const placementSchema = z.enum([
  "auto",
  "top",
  "bottom",
  "left",
  "right",
  "center",
]);
export type Placement = z.infer<typeof placementSchema>;

export const navigationModeSchema = z.enum(["none", "user", "cta"]);
export type NavigationMode = z.infer<typeof navigationModeSchema>;

/** Compares two same-origin path patterns without trailing-slash noise. */
export function normalizeRoute(path: string): string {
  const withLeadingSlash = path.startsWith("/") ? path : `/${path}`;

  if (withLeadingSlash.length > 1 && withLeadingSlash.endsWith("/")) {
    return withLeadingSlash.slice(0, -1);
  }

  return withLeadingSlash;
}

export const completionTypeSchema = z.enum([
  "button",
  "target_click",
  "event",
  "route_reached",
]);
export type CompletionType = z.infer<typeof completionTypeSchema>;

export const backdropSchema = z.enum(["none", "soft", "strong"]);
export type Backdrop = z.infer<typeof backdropSchema>;

/**
 * How a route pattern is compared to `location.pathname`. Patterns never
 * include the origin; multi-route journeys are same-origin by design.
 */
export const routeMatchSchema = z.enum(["exact", "prefix", "glob"]);
export type RouteMatch = z.infer<typeof routeMatchSchema>;

export const routeRuleSchema = z.object({
  pattern: z.string().min(1).max(2048),
  match: routeMatchSchema.default("exact"),
});
export type RouteRule = z.infer<typeof routeRuleSchema>;

export const selectorStrategySchema = z.enum([
  "product_attribute",
  "test_attribute",
  "id",
  "semantic",
  "class",
  "positional",
]);
export type SelectorStrategy = z.infer<typeof selectorStrategySchema>;

/**
 * A single generated selector plus why it was chosen. `stable` selectors are
 * unique on the captured route; positional fallbacks are always fragile.
 */
export const selectorCandidateSchema = z.object({
  selector: z.string().min(1),
  strategy: selectorStrategySchema,
  score: z.number().int().min(0).max(100),
  unique: z.boolean(),
  matchCount: z.number().int().nonnegative().optional(),
});
export type SelectorCandidate = z.infer<typeof selectorCandidateSchema>;

export const selectorHealthSchema = z.enum(["stable", "needs_review", "fragile"]);
export type SelectorHealth = z.infer<typeof selectorHealthSchema>;

export const targetElementSchema = z.object({
  tagName: z.string().min(1).max(64),
  text: z.string().max(160).optional(),
  ariaLabel: z.string().max(160).optional(),
  role: z.string().max(64).optional(),
});
export type TargetElement = z.infer<typeof targetElementSchema>;

/**
 * Everything needed to find a step's anchor again on a later visit. The
 * element metadata is diagnostic only; the selector is the source of truth.
 */
export const stepTargetSchema = z.object({
  route: routeRuleSchema,
  selector: z.string().min(1).max(4096),
  candidates: z.array(selectorCandidateSchema).max(10).default([]),
  health: selectorHealthSchema,
  element: targetElementSchema.optional(),
});
export type StepTarget = z.infer<typeof stepTargetSchema>;

export const stepPresentationSchema = z.object({
  backdrop: backdropSchema.default("soft"),
  showArrow: z.boolean().default(true),
  showProgress: z.boolean().default(true),
  dismissible: z.boolean().default(true),
  primaryActionLabel: z.string().max(40).optional(),
  secondaryActionLabel: z.string().max(40).optional(),
});
export type StepPresentation = z.infer<typeof stepPresentationSchema>;

export const stepNavigationSchema = z.object({
  mode: navigationModeSchema.default("none"),
  /** Same-origin path used when `mode` is `cta`. */
  url: z.string().max(2048).optional(),
});
export type StepNavigation = z.infer<typeof stepNavigationSchema>;

export const stepCompletionSchema = z.object({
  type: completionTypeSchema.default("button"),
  /** Required when `type` is `event`; the host app emits this name. */
  eventName: z.string().max(120).optional(),
  /** Required when `type` is `route_reached`; same-origin path to reach. */
  route: z.string().max(2048).optional(),
});
export type StepCompletion = z.infer<typeof stepCompletionSchema>;

const baseStepShape = {
  id: z.string().min(1),
  title: z.string().max(120).optional(),
  body: z.string().max(600).optional(),
  placement: placementSchema.default("auto"),
  target: stepTargetSchema.optional(),
  navigation: stepNavigationSchema.default({ mode: "none" }),
  completion: stepCompletionSchema.default({ type: "button" }),
  presentation: stepPresentationSchema.default({
    backdrop: "soft",
    showArrow: true,
    showProgress: true,
    dismissible: true,
  }),
};

export const flowStepSchema = z
  .object({
    ...baseStepShape,
    type: stepTypeSchema,
  })
  .superRefine((step, ctx) => {
    if (step.type === "spotlight_tooltip" && !step.target) {
      ctx.addIssue({
        code: "custom",
        path: ["target"],
        message: "A spotlight tooltip needs a target element.",
      });
    }
    if (step.completion.type === "event" && !step.completion.eventName) {
      ctx.addIssue({
        code: "custom",
        path: ["completion", "eventName"],
        message: "Event-based completion needs an event name.",
      });
    }
    if (step.completion.type === "target_click" && !step.target) {
      ctx.addIssue({
        code: "custom",
        path: ["completion", "type"],
        message: "Click-to-complete needs the step's target element.",
      });
    }
    if (step.completion.type === "route_reached") {
      const route = step.completion.route?.trim();

      if (!route || !route.startsWith("/")) {
        ctx.addIssue({
          code: "custom",
          path: ["completion", "route"],
          message: "Route-based completion needs a path starting with /.",
        });
      } else if (
        step.target &&
        normalizeRoute(route) === normalizeRoute(step.target.route.pattern)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["completion", "route"],
          message:
            "A route-based step cannot complete on the route that shows it.",
        });
      }
    }
    if (step.navigation.mode === "cta" && !step.navigation.url) {
      ctx.addIssue({
        code: "custom",
        path: ["navigation", "url"],
        message: "CTA navigation needs a same-origin URL.",
      });
    }
  });
export type FlowStep = z.infer<typeof flowStepSchema>;

/**
 * Immutable published snapshot. Flow steps are stored relationally as drafts;
 * publishing serialises them into this document so a live run can never be
 * changed by an in-progress edit.
 */
export const publishedFlowDefinitionSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  flowId: z.string().min(1),
  version: z.number().int().positive(),
  name: z.string().min(1).max(120),
  /**
   * Optional one-line summary shown in the in-app help launcher. It is not
   * required so every flow published before this field existed stays valid.
   */
  description: z.string().max(280).optional(),
  activationEvent: z.string().max(120).optional(),
  steps: z.array(flowStepSchema).min(1),
  publishedAt: z.iso.datetime(),
});
export type PublishedFlowDefinition = z.infer<
  typeof publishedFlowDefinitionSchema
>;
