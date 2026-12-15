import { NextResponse, type NextRequest } from "next/server";
import {
  getActivePickerSession,
  invalidSessionCorsHeaders,
  pickerCorsHeaders,
} from "@/lib/picker";

type RouteContext = { params: Promise<{ sessionId: string }> };

const INVALID_SESSION = "This picker session is invalid, used, or has expired.";

/**
 * Session bootstrap for the in-app picker. The session id is the capability; no
 * cookie is sent cross-origin. CORS is limited to the demo origin recorded when
 * the dashboard created the session.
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

  return NextResponse.json(
    {
      sessionId: session.id,
      projectId: session.projectId,
      projectName: session.projectName,
      environmentKind: session.environmentKind,
      flowName: session.flowName,
      dashboardOrigin: session.dashboardOrigin,
      expiresAt: session.expiresAt.toISOString(),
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
    // Let the preflight succeed so the real POST can return the readable 404.
    return new NextResponse(null, {
      status: 204,
      headers: invalidSessionCorsHeaders(origin),
    });
  }

  if (origin !== session.origin) {
    return new NextResponse(null, { status: 403 });
  }

  return new NextResponse(null, {
    status: 204,
    headers: pickerCorsHeaders(session.origin, origin),
  });
}
