import "server-only";

import {
  guideCatalogResponseSchema,
  type GuideCatalogResponse,
} from "@onboarding/schemas";
import {
  getPublishedFlowsForEnvironment,
  type DeliveryEnvironment,
} from "@/lib/delivery";
import { getDeliveryState } from "@/lib/delivery-gate";

/**
 * The help launcher's read model: one lightweight row per published guide.
 *
 * It deliberately never includes step bodies, selectors, target metadata or
 * draft data. Delivery authorization (public key, allowed origin) is enforced
 * by the route before this is called, and the same entitlement/usage gate as
 * flow delivery decides whether anything can be served at all.
 */
export async function getGuideCatalogForEnvironment(
  environment: DeliveryEnvironment,
  publicKey: string,
): Promise<GuideCatalogResponse> {
  const fetchedAt = new Date().toISOString();

  const delivery = await getDeliveryState(environment.organizationId);

  if (delivery.paused) {
    return guideCatalogResponseSchema.parse({
      projectKey: publicKey,
      environment: environment.kind.toLowerCase(),
      fetchedAt,
      paused: delivery.reason,
      guides: [],
    });
  }

  const flows = await getPublishedFlowsForEnvironment(environment);

  const guides = flows.map((flow) => {
    const routes: Array<{ pattern: string; match: "exact" | "prefix" | "glob" }> =
      [];
    const seen = new Set<string>();

    for (const step of flow.steps) {
      if (!step.target) continue;

      const { pattern, match } = step.target.route;
      const key = `${match}:${pattern}`;

      if (!seen.has(key)) {
        seen.add(key);
        routes.push({ pattern, match });
      }
    }

    const description = flow.description?.trim();
    const stepCount = flow.steps.length;
    const estimatedMinutes = Math.max(1, Math.ceil((stepCount * 25) / 60));

    return {
      flowId: flow.flowId,
      title: flow.name,
      ...(description ? { description } : {}),
      version: flow.version,
      stepCount,
      routes,
      estimatedMinutes,
      publishedAt: flow.publishedAt,
    };
  });

  return guideCatalogResponseSchema.parse({
    projectKey: publicKey,
    environment: environment.kind.toLowerCase(),
    fetchedAt,
    guides,
  });
}
