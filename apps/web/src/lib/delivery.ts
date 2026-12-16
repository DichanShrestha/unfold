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
  organizationId: string;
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
      project: { select: { name: true, organizationId: true } },
    },
  });

  if (!environment) {
    return null;
  }

  return {
    id: environment.id,
    kind: environment.kind,
    organizationId: environment.project.organizationId,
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
export async function getPublishedFlowsForEnvironment(
  environment: DeliveryEnvironment,
): Promise<PublishedFlowDefinition[]> {
  const flows = await getDb().flow.findMany({
    where: { projectId: environment.projectId, status: "PUBLISHED" },
    orderBy: { createdAt: "asc" },
    select: {
      activeVersion: {
        select: { definition: true, version: true },
      },
      versions: {
        orderBy: { version: "desc" },
        take: 1,
        select: { definition: true, version: true },
      },
    },
  });

  const definitions: PublishedFlowDefinition[] = [];

  for (const flow of flows) {
    // The active pointer wins so a rollback is visible immediately. Flows
    // published before the pointer existed fall back to their latest version.
    const snapshot = flow.activeVersion ?? flow.versions[0];
    const parsed = publishedFlowDefinitionSchema.safeParse(snapshot?.definition);

    if (parsed.success) {
      definitions.push(parsed.data);
    }
  }

  return definitions;
}

/** Key-based convenience used by the preview/dev checks and the SDK route. */
export async function getPublishedFlows(
  publicKey: string,
): Promise<PublishedFlowDefinition[] | null> {
  const environment = await getDeliveryEnvironment(publicKey);

  return environment ? getPublishedFlowsForEnvironment(environment) : null;
}

export function corsHeaders(
  allowedOrigin: string | null,
  methods = "GET,OPTIONS",
): Record<string, string> {
  const headers: Record<string, string> = {
    vary: "Origin",
    "cache-control": "private, max-age=30",
  };

  if (allowedOrigin) {
    headers["access-control-allow-origin"] = allowedOrigin;
    headers["access-control-allow-methods"] = methods;
    headers["access-control-allow-headers"] = "content-type";
    headers["access-control-max-age"] = "600";
  }

  return headers;
}

export function deliveryCorsHeaders(
  allowedOrigin: string | null,
): Record<string, string> {
  return corsHeaders(allowedOrigin, "GET,OPTIONS");
}

export function eventsCorsHeaders(
  allowedOrigin: string | null,
): Record<string, string> {
  return {
    ...corsHeaders(allowedOrigin, "POST,OPTIONS"),
    "cache-control": "no-store",
  };
}
