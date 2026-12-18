import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import {
  getActivePickerSession,
  invalidSessionCorsHeaders,
  pickerCorsHeaders,
} from "@/lib/picker";
import { summarizeFlowStep } from "@/lib/step-target";

type RouteContext = { params: Promise<{ sessionId: string }> };

const INVALID_SESSION = "This picker session is invalid or has expired.";

/**
 * Session bootstrap for the in-app picker. The session id is the capability; no
 * cookie is sent cross-origin. CORS is limited to the app origin recorded when
 * the dashboard created the session.
 *
 * The response includes the current draft steps so the picker can show a live
 * tray of what has already been added and let the user undo their own picks.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const { sessionId } = await context.params;
  const session = await getActivePickerSession(sessionId);
  const origin = request.headers.get("origin");

  if (!session) {
    return NextResponse.json(
      { error: INVALID_SESSION },
      { status: 404, headers: invalidSessionCorsHeaders(origin) },
    );
  }

  if (origin !== session.origin) {
    return NextResponse.json(
      { error: "This origin may not use the session." },
      { status: 403, headers: pickerCorsHeaders(session.origin, origin) },
    );
  }

  const steps = await getDb().flowStep.findMany({
    where: { flowId: session.flowId },
    orderBy: { position: "asc" },
    select: {
      id: true,
      position: true,
      label: true,
      title: true,
      routePattern: true,
      targetSelector: true,
      targetMetadata: true,
    },
  });

  return NextResponse.json(
    {
      sessionId: session.id,
      projectId: session.projectId,
      projectName: session.projectName,
      environmentKind: session.environmentKind,
      flowId: session.flowId,
      flowName: session.flowName,
      dashboardOrigin: session.dashboardOrigin,
      expiresAt: session.expiresAt.toISOString(),
      steps: steps.map((step) => summarizeFlowStep(step, session.id)),
    },
    {
      status: 200,
      headers: {
        ...pickerCorsHeaders(session.origin, origin),
        "cache-control": "no-store",
      },
    },
  );
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
  const { sessionId } = await context.params;
  const session = await getActivePickerSession(sessionId);
  const origin = request.headers.get("origin");

  if (!session) {
    // Let the preflight succeed so the real GET can return the readable 404.
    return new NextResponse(null, {
      status: 204,
      headers: invalidSessionCorsHeaders(origin),
    });
  }

  if (origin !== session.origin) {
    return NextResponse.json(
      { error: "This origin may not use the session." },
      { status: 403 },
    );
  }

  return new NextResponse(null, {
    status: 204,
    headers: pickerCorsHeaders(session.origin, origin),
  });
}
