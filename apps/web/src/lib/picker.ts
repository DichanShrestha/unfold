import "server-only";

import { getDb } from "@/lib/db";
import { getProjectForUser } from "@/lib/tenancy";

/**
 * Picker sessions are capability URLs: the random session id is the only
 * credential the customer's app receives. It is scoped to one environment and
 * one draft flow, expires quickly, and can append several steps while active.
 *
 * Nothing from the launch URL is trusted for authorization; the recorded app
 * origin and dashboard origin are re-checked on every request.
 */
export const PICKER_SESSION_TTL_MS = 30 * 60 * 1000;

/**
 * The app origin the picker and preview open in.
 *
 * It is the environment's first allowed origin — the same origin delivery is
 * checked against, and the one the Install surface tells the customer to add.
 * There is deliberately no global demo-origin fallback here: a production
 * dashboard must never send a customer to localhost.
 */
export function getAppOrigin(environment: {
  allowedOrigins: string[];
}): string | null {
  for (const candidate of environment.allowedOrigins) {
    try {
      const url = new URL(candidate);

      if (url.protocol === "http:" || url.protocol === "https:") {
        return url.origin;
      }
    } catch {
      // Ignore a malformed origin; the next one may still be usable.
    }
  }

  return null;
}

/**
 * Preview is opened from the flow editor, which is not environment-scoped, so
 * prefer the most production-like environment that has an allowed origin.
 */
export function getPreferredAppOrigin(
  environments: Array<{ kind: string; allowedOrigins: string[] }>,
): string | null {
  const rank = ["PRODUCTION", "STAGING", "DEVELOPMENT"];

  const ordered = [...environments].sort(
    (a, b) =>
      (rank.indexOf(a.kind) === -1 ? rank.length : rank.indexOf(a.kind)) -
      (rank.indexOf(b.kind) === -1 ? rank.length : rank.indexOf(b.kind)),
  );

  for (const environment of ordered) {
    const origin = getAppOrigin(environment);

    if (origin) {
      return origin;
    }
  }

  return null;
}


export type CreatedPickerSession = {
  sessionId: string;
  demoUrl: string;
  flowName: string;
  expiresAt: Date;
};

/**
 * Creates (or reuses) the draft flow the picker writes into, then a session.
 * The flow is deliberately boring: one draft called "First tour" until the
 * builder milestone adds naming and step management.
 */
export async function createPickerSession(input: {
  userId: string;
  projectId: string;
  environmentId?: string;
  /** When provided, picks append to this draft flow instead of the first one. */
  flowId?: string;
  dashboardOrigin: string;
}): Promise<CreatedPickerSession | null> {
  const project = await getProjectForUser(input.userId, input.projectId);

  if (!project) {
    return null;
  }

  const environment =
    project.environments.find((item) => item.id === input.environmentId) ??
    project.environments.find((item) => item.kind === "DEVELOPMENT") ??
    project.environments[0];

  if (!environment) {
    return null;
  }

  const origin = getAppOrigin(environment);

  if (!origin) {
    // No allowed origin means there is no app we can safely send the picker to.
    return null;
  }

  const db = getDb();

  const requestedFlow = input.flowId
    ? await db.flow.findFirst({
        where: { id: input.flowId, projectId: project.id },
        select: { id: true, name: true },
      })
    : null;

  if (input.flowId && !requestedFlow) {
    // A flow id was supplied but does not belong to this project.
    return null;
  }

  const flow =
    requestedFlow ??
    (await db.flow.findFirst({
      where: { projectId: project.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    })) ??
    (await db.flow.create({
      data: { projectId: project.id, name: "First tour" },
      select: { id: true, name: true },
    }));

  const expiresAt = new Date(Date.now() + PICKER_SESSION_TTL_MS);

  const session = await db.pickerSession.create({
    data: {
      environmentId: environment.id,
      projectId: project.id,
      flowId: flow.id,
      createdByUserId: input.userId,
      origin,
      dashboardOrigin: input.dashboardOrigin,
      expiresAt,
    },
    select: { id: true },
  });

  const demoUrl = new URL(origin);
  // The session id is a bearer capability, so it travels in the fragment:
  // fragments are not sent in `Referer` or server access logs, unlike a query.
  const handoff = new URLSearchParams();
  handoff.set("onboarding_picker", session.id);
  handoff.set("dashboard_origin", input.dashboardOrigin);
  demoUrl.hash = handoff.toString();

  return {
    sessionId: session.id,
    demoUrl: demoUrl.toString(),
    flowName: flow.name,
    expiresAt,
  };
}

export type ActivePickerSession = {
  id: string;
  projectId: string;
  flowId: string;
  origin: string;
  dashboardOrigin: string;
  expiresAt: Date;
  createdAt: Date;
  projectName: string;
  environmentKind: string;
  flowName: string;
};

export async function getActivePickerSession(
  sessionId: string,
): Promise<ActivePickerSession | null> {
  const session = await getDb().pickerSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      projectId: true,
      flowId: true,
      origin: true,
      dashboardOrigin: true,
      expiresAt: true,
      consumedAt: true,
      createdAt: true,
      project: { select: { name: true } },
      environment: { select: { kind: true } },
      flow: { select: { name: true } },
    },
  });

  if (!session || session.consumedAt || session.expiresAt <= new Date()) {
    return null;
  }

  return {
    id: session.id,
    projectId: session.projectId,
    flowId: session.flowId,
    origin: session.origin,
    dashboardOrigin: session.dashboardOrigin,
    expiresAt: session.expiresAt,
    createdAt: session.createdAt,
    projectName: session.project.name,
    environmentKind: session.environment.kind,
    flowName: session.flow.name,
  };
}

/**
 * CORS is granted only to the origin recorded when the dashboard created the
 * session. No credentials are allowed: the session id is the capability.
 */
export function pickerCorsHeaders(
  allowedOrigin: string,
  requestOrigin: string | null,
): Record<string, string> {
  if (!requestOrigin || requestOrigin !== allowedOrigin) {
    return { vary: "Origin" };
  }

  return {
    "access-control-allow-origin": allowedOrigin,
    "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "600",
    vary: "Origin",
  };
}

/**
 * An unknown, revoked or expired session has no recorded origin left to compare
 * against. Without any CORS header the picker would only see an opaque
 * "Failed to fetch", so the error stays readable by reflecting the request
 * origin. The body carries one fixed sentence and grants no capability, and a
 * wrong-origin request against a *valid* session is still refused without it.
 */
export function invalidSessionCorsHeaders(
  requestOrigin: string | null,
): Record<string, string> {
  if (!requestOrigin) {
    return { vary: "Origin" };
  }

  return {
    ...pickerCorsHeaders(requestOrigin, requestOrigin),
    "cache-control": "no-store",
  };
}
