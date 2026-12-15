import "server-only";

import { publishedFlowDefinitionSchema, type PublishedFlowDefinition } from "@onboarding/schemas";
import { getDb } from "@/lib/db";

/**
 * Published-flow delivery. Authorization is the environment's public key plus
 * an exact-origin allow-list; there is no dashboard session and no cookie on
 * the customer's origin. Only immutable `flow_versions` rows are read, never
 * draft steps.
 */

export type DeliveryEnvironment = {
  id: string;
  kind: "DEVELOPMENT" | "STAGING" | "PRODUCTION";
  projectId: string;
  projectName: string;
  allowedOrigins: string[];
};

export async function getDeliveryEnvironment(
  publicKey: string,
): Promise<DeliveryEnvironment | null> {
  if (!publicKey || publicKey.length > 200) {
    return null;
  }

  const environment = await getDb().environment.findUnique({
    where: { publicKey },
    select: {
      id: true,
      kind: true,
      projectId: true,
      allowedOrigins: true,
      project: { select: { name: true } },
    },
  });

  if (!environment) {
    return null;
  }

  return {
    id: environment.id,
    kind: environment.kind,
    projectId: environment.projectId,
    projectName: environment.project.name,
    allowedOrigins: environment.allowedOrigins,
  };
}

/**
 * Origins are compared as the browser sends them: scheme, host and port. A
 * missing `Origin` is refused rather than trusted, because an SDK request is
 * always cross-origin and every browser sends one.
 */
export function isOriginAllowed(
  environment: DeliveryEnvironment,
  requestOrigin: string | null,
): boolean {
  return (
    requestOrigin !== null && environment.allowedOrigins.includes(requestOrigin)
  );
}

/**
 * Latest valid snapshot per published flow. An invalid snapshot is skipped
 * instead of failing the whole response, so one bad publish cannot take every
 * tour in the environment offline.
 */
export async function getPublishedFlows(
  publicKey: string,
): Promise<PublishedFlowDefinition[] | null> {
  const environment = await getDeliveryEnvironment(publicKey);

  if (!environment) {
    return null;
  }

  const flows = await getDb().flow.findMany({
    where: { projectId: environment.projectId, status: "PUBLISHED" },
    orderBy: { createdAt: "asc" },
    select: {
      versions: {
        orderBy: { version: "desc" },
        take: 1,
        select: { definition: true },
      },
    },
  });

  const definitions: PublishedFlowDefinition[] = [];

  for (const flow of flows) {
    const parsed = publishedFlowDefinitionSchema.safeParse(
      flow.versions[0]?.definition,
    );

    if (parsed.success) {
      definitions.push(parsed.data);
    }
  }

  return definitions;
}

export function deliveryCorsHeaders(
  allowedOrigin: string | null,
): Record<string, string> {
  const headers: Record<string, string> = {
    vary: "Origin",
    "cache-control": "private, max-age=30",
  };

  if (allowedOrigin) {
    headers["access-control-allow-origin"] = allowedOrigin;
    headers["access-control-allow-methods"] = "GET,OPTIONS";
    headers["access-control-allow-headers"] = "content-type";
    headers["access-control-max-age"] = "600";
  }

  return headers;
}
