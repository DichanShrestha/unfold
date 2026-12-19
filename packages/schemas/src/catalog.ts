import { z } from "zod";
import { routeRuleSchema } from "./flow";

/**
 * The help launcher only needs enough to render a list. A catalog entry must
 * never contain step bodies, selectors or target metadata: those stay in the
 * delivery response, which the runtime has already validated for the current
 * environment.
 */
export const guideSummarySchema = z.object({
  flowId: z.string().min(1),
  title: z.string().min(1).max(120),
  description: z.string().max(280).optional(),
  version: z.number().int().positive(),
  stepCount: z.number().int().nonnegative(),
  /** Unique routes the guide touches, used for contextual suggestions. */
  routes: z.array(routeRuleSchema).max(50),
  /** Rough reading time derived from the step count, for display only. */
  estimatedMinutes: z.number().int().positive(),
  publishedAt: z.iso.datetime(),
});
export type GuideSummary = z.infer<typeof guideSummarySchema>;

export const guideCatalogResponseSchema = z.object({
  projectKey: z.string().min(1),
  environment: z.string().min(1),
  fetchedAt: z.iso.datetime(),
  /** Present only when delivery is deliberately paused for the workspace. */
  paused: z.enum(["billing", "usage"]).optional(),
  guides: z.array(guideSummarySchema),
});
export type GuideCatalogResponse = z.infer<typeof guideCatalogResponseSchema>;

/** How a run was started, used for attribution in the funnel. */
export const startSourceSchema = z.enum(["automatic", "manual", "launcher"]);
export type StartSource = z.infer<typeof startSourceSchema>;
