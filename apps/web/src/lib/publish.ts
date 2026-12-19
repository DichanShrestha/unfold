import {
  flowStepSchema,
  placementSchema,
  publishedFlowDefinitionSchema,
  routeMatchSchema,
  suggestedStepTitle,
  type FlowStep,
} from "@onboarding/schemas";
import { z } from "zod";

/**
 * Converts relational draft rows into the immutable document the runtime reads.
 * The picker only stores the parts it can observe (route, selector, candidates,
 * health); everything else falls back to contract defaults so a published flow
 * is always a complete, validated document.
 */

type DraftStep = {
  id: string;
  position: number;
  type: string;
  title: string | null;
  body: string | null;
  placement: string;
  routePattern: string;
  routeMatch: string;
  targetSelector: string | null;
  targetMetadata: unknown;
  navigationMode: string;
  navigationUrl: string | null;
  completionType: string;
  completionEvent: string | null;
  completionRoute: string | null;
  presentation: unknown;
};

export type BuildDefinitionInput = {
  flowId: string;
  name: string;
  description?: string | null;
  activationEvent: string | null;
  version: number;
  publishedAt: Date;
  steps: DraftStep[];
};

export type BuildResult =
  | { ok: true; definition: z.infer<typeof publishedFlowDefinitionSchema> }
  | { ok: false; error: string };

const selectorHealth = z.enum(["stable", "needs_review", "fragile"]);
const candidatesSchema = z.array(
  z.object({
    selector: z.string().min(1),
    strategy: z.enum([
      "product_attribute",
      "test_attribute",
      "id",
      "semantic",
      "class",
      "positional",
    ]),
    score: z.number().int().min(0).max(100),
    unique: z.boolean(),
    matchCount: z.number().int().nonnegative().optional(),
  }),
);
const elementSchema = z.object({
  tagName: z.string().min(1).max(64),
  text: z.string().max(160).optional(),
  ariaLabel: z.string().max(160).optional(),
  role: z.string().max(64).optional(),
});

function targetMetadata(value: unknown) {
  const parsed = z
    .object({
      candidates: candidatesSchema.optional(),
      health: selectorHealth.optional(),
      element: elementSchema.optional(),
    })
    .safeParse(value ?? {});

  return parsed.success ? parsed.data : {};
}

function toFlowStep(step: DraftStep, index: number): FlowStep {
  const metadata = targetMetadata(step.targetMetadata);
  const placement = placementSchema.safeParse(step.placement);
  const match = routeMatchSchema.safeParse(step.routeMatch);

  return flowStepSchema.parse({
    id: step.id,
    type:
      step.type === "tooltip" || step.type === "spotlight_tooltip"
        ? "spotlight_tooltip"
        : "welcome_modal",
    title:
      step.title?.trim() ||
      suggestedStepTitle(metadata.element) ||
      `Step ${index + 1}`,
    body: step.body ?? undefined,
    placement: placement.success ? placement.data : "auto",
    presentation: {
      ...(step.presentation && typeof step.presentation === "object"
        ? (step.presentation as Record<string, unknown>)
        : {}),
      showProgress:
        (step.presentation as { showProgress?: boolean } | null)?.showProgress !==
        false,
    },
    target: step.targetSelector
      ? {
          route: {
            pattern: step.routePattern,
            match: match.success ? match.data : "exact",
          },
          selector: step.targetSelector,
          candidates: metadata.candidates ?? [],
          health: metadata.health ?? "needs_review",
          element: metadata.element,
        }
      : undefined,
    navigation: {
      mode:
        step.navigationMode === "cta" || step.navigationMode === "user"
          ? step.navigationMode
          : "none",
      url: step.navigationUrl ?? undefined,
    },
    completion: {
      type:
        step.completionType === "event" ||
        step.completionType === "route_reached" ||
        step.completionType === "target_click"
          ? step.completionType
          : "button",
      eventName: step.completionEvent ?? undefined,
      route: step.completionRoute ?? undefined,
    },
  });
}

export function buildPublishedDefinition(input: BuildDefinitionInput): BuildResult {
  if (input.steps.length === 0) {
    return { ok: false, error: "Add at least one step before publishing." };
  }

  try {
    const definition = publishedFlowDefinitionSchema.parse({
      schemaVersion: 1,
      flowId: input.flowId,
      version: input.version,
      name: input.name,
      description: input.description?.trim() || undefined,
      activationEvent: input.activationEvent ?? undefined,
      steps: input.steps.map((step, index) => toFlowStep(step, index)),
      publishedAt: input.publishedAt.toISOString(),
    });

    return { ok: true, definition };
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      const path = issue?.path.join(".") ?? "step";
      return {
        ok: false,
        error: `${path}: ${issue?.message ?? "invalid flow definition"}`,
      };
    }

    return { ok: false, error: "Could not build the flow definition." };
  }
}
