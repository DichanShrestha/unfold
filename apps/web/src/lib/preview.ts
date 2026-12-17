import "server-only";

import { getDb } from "@/lib/db";
import { getPreferredAppOrigin } from "@/lib/picker";
import { buildPublishedDefinition, type BuildResult } from "@/lib/publish";

/**
 * Draft preview capabilities.
 *
 * A preview session is a short-lived bearer token in the URL fragment, exactly
 * like a picker session, but reusable for the length of a preview: the customer
 * app reloads and navigates while previewing. The recorded app origin must
 * match the request's `Origin`, and nothing from the URL is trusted. The origin
 * is the first allowed origin of the most production-like environment.
 *
 * Previews never write a `flow_versions` row and never reach the analytics
 * tables; the runtime disables event reporting while previewing.
 */
export const PREVIEW_SESSION_TTL_MS = 15 * 60 * 1000;

export type CreatedPreviewSession = {
  sessionId: string;
  demoUrl: string;
  expiresAt: Date;
};

export async function createPreviewSession(input: {
  userId: string;
  projectId: string;
  flowId: string;
  dashboardOrigin: string;
}): Promise<CreatedPreviewSession | null> {
  const flow = await getDb().flow.findFirst({
    where: {
      id: input.flowId,
      projectId: input.projectId,
      project: {
        organization: { memberships: { some: { userId: input.userId } } },
      },
    },
    select: {
      id: true,
      projectId: true,
      project: {
        select: {
          environments: {
            orderBy: { createdAt: "asc" },
            select: { kind: true, allowedOrigins: true },
          },
        },
      },
    },
  });

  if (!flow) {
    return null;
  }

  const origin = getPreferredAppOrigin(flow.project.environments);

  if (!origin) {
    return null;
  }

  const expiresAt = new Date(Date.now() + PREVIEW_SESSION_TTL_MS);
  const session = await getDb().previewSession.create({
    data: {
      projectId: flow.projectId,
      flowId: flow.id,
      createdByUserId: input.userId,
      origin,
      dashboardOrigin: input.dashboardOrigin,
      expiresAt,
    },
    select: { id: true, origin: true, expiresAt: true },
  });

  return {
    sessionId: session.id,
    demoUrl: `${session.origin}/#onboarding_preview=${session.id}`,
    expiresAt: session.expiresAt,
  };
}

export type PreviewLookup =
  | { ok: true; flowId: string; origin: string; expiresAt: Date; build: BuildResult }
  | { ok: false; status: 403 | 404; reason: "missing" | "expired" | "origin" };

/**
 * Resolves a preview token and builds the draft with the same function that
 * publishing uses, so a preview cannot show a document that a publish would
 * reject. The caller decides how to render `build.error`.
 */
export async function getPreviewLookup(
  token: string,
  origin: string | null,
): Promise<PreviewLookup> {
  if (!token) {
    return { ok: false, status: 404, reason: "missing" };
  }

  const session = await getDb().previewSession.findUnique({
    where: { id: token },
    select: {
      id: true,
      origin: true,
      expiresAt: true,
      flow: {
        select: {
          id: true,
          name: true,
          activationEvent: true,
          versions: {
            orderBy: { version: "desc" },
            take: 1,
            select: { version: true },
          },
          steps: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              position: true,
              type: true,
              title: true,
              body: true,
              placement: true,
              routePattern: true,
              routeMatch: true,
              targetSelector: true,
              targetMetadata: true,
              navigationMode: true,
              navigationUrl: true,
              completionType: true,
              completionEvent: true,
              completionRoute: true,
              presentation: true,
            },
          },
        },
      },
    },
  });

  if (!session) {
    return { ok: false, status: 404, reason: "missing" };
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    return { ok: false, status: 404, reason: "expired" };
  }

  if (!origin || origin !== session.origin) {
    return { ok: false, status: 403, reason: "origin" };
  }

  const nextVersion = (session.flow.versions[0]?.version ?? 0) + 1;

  return {
    ok: true,
    flowId: session.flow.id,
    origin: session.origin,
    expiresAt: session.expiresAt,
    build: buildPublishedDefinition({
      flowId: session.flow.id,
      name: session.flow.name,
      activationEvent: session.flow.activationEvent,
      version: nextVersion,
      publishedAt: new Date(),
      steps: session.flow.steps,
    }),
  };
}
