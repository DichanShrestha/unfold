import { NextResponse, type NextRequest } from "next/server";
import { pickerSelectionSchema } from "@onboarding/schemas";
import { getDb } from "@/lib/db";
import {
  getActivePickerSession,
  invalidSessionCorsHeaders,
  pickerCorsHeaders,
  type ActivePickerSession,
} from "@/lib/picker";

type RouteContext = { params: Promise<{ sessionId: string }> };

const INVALID_SESSION = "This picker session is invalid or has expired.";

function forbidden(session: ActivePickerSession, origin: string | null) {
  return NextResponse.json(
    { error: "This origin may not use the session." },
    { status: 403, headers: pickerCorsHeaders(session.origin, origin) },
  );
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
  const { sessionId } = await context.params;
  const session = await getActivePickerSession(sessionId);
  const origin = request.headers.get("origin");

  if (!session) {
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

/**
 * Appends a picker selection to the session's draft flow. One session can add
 * several steps while it is active; scope, origin and expiry are enforced from
 * the database row on every request.
 */
export async function POST(request: NextRequest, context: RouteContext) {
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
    return forbidden(session, origin);
  }

  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Expected a JSON body." },
      { status: 400, headers: pickerCorsHeaders(session.origin, origin) },
    );
  }

  const parsed = pickerSelectionSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "The selection did not match the picker contract." },
      { status: 422, headers: pickerCorsHeaders(session.origin, origin) },
    );
  }

  const selection = parsed.data;

  if (!selection.route.startsWith("/") || selection.route.includes("://")) {
    return NextResponse.json(
      { error: "The route must be a same-origin path." },
      { status: 422, headers: pickerCorsHeaders(session.origin, origin) },
    );
  }

  const db = getDb();

  try {
    const step = await db.$transaction(async (transaction) => {
      const last = await transaction.flowStep.findFirst({
        where: { flowId: session.flowId },
        orderBy: { position: "desc" },
        select: { position: true },
      });

      const step = await transaction.flowStep.create({
        data: {
          flowId: session.flowId,
          position: (last?.position ?? -1) + 1,
          type: "spotlight_tooltip",
          routePattern: selection.route,
          routeMatch: "exact",
          targetSelector: selection.selector,
          targetMetadata: {
            candidates: selection.candidates,
            health: selection.health,
            element: selection.element,
            pageTitle: selection.pageTitle,
            pickedAt: selection.pickedAt,
          },
        },
        select: { position: true },
      });

      // A new draft step is an unpublished change even though no existing
      // flow_step row was edited. Touching the flow keeps the editor's
      // draft-vs-live indicator honest.
      await transaction.flow.update({
        where: { id: session.flowId },
        data: { updatedAt: new Date() },
      });

      return step;
    });

    return NextResponse.json(
      {
        stepPosition: step.position,
        projectId: session.projectId,
        flowName: session.flowName,
      },
      { status: 201, headers: pickerCorsHeaders(session.origin, origin) },
    );
  } catch (error) {
    console.error("[picker] selection failed", error);

    return NextResponse.json(
      { error: "Could not save the selection." },
      { status: 500, headers: pickerCorsHeaders(session.origin, origin) },
    );
  }
}
