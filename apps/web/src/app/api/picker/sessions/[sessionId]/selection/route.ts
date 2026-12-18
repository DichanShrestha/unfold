import { NextResponse, type NextRequest } from "next/server";
import { pickerSelectionSchema, suggestedStepTitle } from "@onboarding/schemas";
import { deleteStepAndCompact } from "@/lib/builder";
import { getDb } from "@/lib/db";
import {
  getActivePickerSession,
  invalidSessionCorsHeaders,
  pickerCorsHeaders,
  type ActivePickerSession,
} from "@/lib/picker";
import { readPickerSessionId, summarizeFlowStep } from "@/lib/step-target";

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

const stepSummarySelect = {
  id: true,
  position: true,
  label: true,
  title: true,
  routePattern: true,
  targetSelector: true,
  targetMetadata: true,
} as const;

async function currentSteps(flowId: string, sessionId: string) {
  const steps = await getDb().flowStep.findMany({
    where: { flowId },
    orderBy: { position: "asc" },
    select: stepSummarySelect,
  });

  return steps.map((step) => summarizeFlowStep(step, sessionId));
}

/**
 * Appends a picker selection to the session's draft flow. One session can add
 * several steps while it is active; scope, origin and expiry are enforced from
 * the database row on every request.
 *
 * New picks get a sensible editable title from the captured element metadata,
 * so they arrive in the tour as recognizable steps instead of "Untitled step".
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

      const created = await transaction.flowStep.create({
        data: {
          flowId: session.flowId,
          position: (last?.position ?? -1) + 1,
          type: "spotlight_tooltip",
          title: suggestedStepTitle(selection.element) || null,
          routePattern: selection.route,
          routeMatch: "exact",
          targetSelector: selection.selector,
          targetMetadata: {
            candidates: selection.candidates,
            health: selection.health,
            element: selection.element,
            pageTitle: selection.pageTitle,
            pickedAt: selection.pickedAt,
            pickerSessionId: session.id,
          },
        },
        select: stepSummarySelect,
      });

      // A new draft step is an unpublished change even though no existing
      // flow_step row was edited. Touching the flow keeps the editor's
      // draft-vs-live indicator honest.
      await transaction.flow.update({
        where: { id: session.flowId },
        data: { updatedAt: new Date() },
      });

      return created;
    });

    return NextResponse.json(
      {
        stepPosition: step.position,
        projectId: session.projectId,
        flowName: session.flowName,
        step: summarizeFlowStep(step, session.id),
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

/**
 * Removes a step created during this picker session (Undo). Steps that already
 * existed in the draft are not removable here: the metadata carries the
 * creating session id, so the picker can undo its own work without exposing a
 * general delete endpoint through the unauthenticated capability.
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  const { sessionId } = await context.params;
  const session = await getActivePickerSession(sessionId);
  const origin = request.headers.get("origin");
  const headers = pickerCorsHeaders(session?.origin ?? "", origin);

  if (!session) {
    return NextResponse.json(
      { error: INVALID_SESSION },
      { status: 404, headers: { ...invalidSessionCorsHeaders(origin), ...headers } },
    );
  }

  if (origin !== session.origin) {
    return forbidden(session, origin);
  }

  let requestedId = request.nextUrl.searchParams.get("stepId") ?? "";

  if (!requestedId) {
    try {
      const body = (await request.json()) as { stepId?: unknown };
      if (typeof body.stepId === "string") requestedId = body.stepId;
    } catch {
      // The query string is optional; undo-last works without a body.
    }
  }

  const db = getDb();
  const steps = await db.flowStep.findMany({
    where: { flowId: session.flowId },
    orderBy: { position: "asc" },
    select: stepSummarySelect,
  });
  const owned = steps.filter(
    (step) => readPickerSessionId(step.targetMetadata) === session.id,
  );
  const target = requestedId
    ? owned.find((step) => step.id === requestedId)
    : owned.at(-1);

  if (!target) {
    return NextResponse.json(
      { error: "That step cannot be undone from the picker." },
      { status: 404, headers },
    );
  }

  try {
    await deleteStepAndCompact(db, {
      flowId: session.flowId,
      stepId: target.id,
    });
    await db.flow.update({
      where: { id: session.flowId },
      data: { updatedAt: new Date() },
    });

    return NextResponse.json(
      {
        removedId: target.id,
        projectId: session.projectId,
        flowName: session.flowName,
        steps: await currentSteps(session.flowId, session.id),
      },
      { status: 200, headers },
    );
  } catch (error) {
    console.error("[picker] undo failed", error);

    return NextResponse.json(
      { error: "Could not remove the step." },
      { status: 500, headers },
    );
  }
}
