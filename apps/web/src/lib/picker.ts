import "server-only";

import { getDb } from "@/lib/db";
import { getProjectForUser } from "@/lib/tenancy";

/**
 * Picker sessions are capability URLs: the random session id is the only
 * credential the customer's app receives. It is scoped to one environment and
 * one draft flow, expires quickly, and is consumed by the first selection.
 *
 * Nothing from the launch URL is trusted for authorization; the recorded demo
 * origin and dashboard origin are re-checked on every request.
 */
export const PICKER_SESSION_TTL_MS = 30 * 60 * 1000;

export function getDemoOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_DEMO_URL ?? "http://localhost:3001";

  try {
    return new URL(configured).origin;
  } catch {
    return "http://localhost:3001";
  }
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
  dashboardOrigin: string;
}): Promise<CreatedPickerSession | null> {
  const project = await getProjectForUser(input.userId, input.projectId);

  if (!project) {
    return null;
  }

  const environment =
    project.environments.find((item) => item.kind === "DEVELOPMENT") ??
    project.environments[0];

  if (!environment) {
    return null;
  }

  const db = getDb();
  const origin = getDemoOrigin();

  const flow =
    (await db.flow.findFirst({
      where: { projectId: project.id, status: "DRAFT" },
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
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "600",
    vary: "Origin",
  };
}

/**
 * An unknown, used or expired session has no recorded origin left to compare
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
