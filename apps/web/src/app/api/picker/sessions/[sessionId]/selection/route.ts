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

const INVALID_SESSION = "This picker session is invalid, used, or has expired.";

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
 * Stores one picker selection on the session's draft flow and consumes the
 * session. The dashboard never trusts the launch URL: session scope, origin,
 * expiry and single-use are all enforced from the database row.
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
      const consumed = await transaction.pickerSession.updateMany({
        where: { id: session.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });

      if (consumed.count === 0) {
        throw new Error("SESSION_ALREADY_USED");
      }

      const last = await transaction.flowStep.findFirst({
        where: { flowId: session.flowId },
        orderBy: { position: "desc" },
        select: { position: true },
      });

      return transaction.flowStep.create({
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
    const code =
      error instanceof Error && error.message === "SESSION_ALREADY_USED"
        ? 409
        : 500;

    console.error("[picker] selection failed", error);

    return NextResponse.json(
      {
        error:
          code === 409
            ? "This picker session was already used."
            : "Could not save the selection.",
      },
      { status: code, headers: pickerCorsHeaders(session.origin, origin) },
    );
  }
}
