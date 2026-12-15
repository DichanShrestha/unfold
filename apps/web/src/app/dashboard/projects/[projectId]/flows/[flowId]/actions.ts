"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { normalizeRoute } from "@onboarding/schemas";
import { requireUser } from "@/lib/auth";
import { deleteStepAndCompact, moveStepWithinFlow } from "@/lib/builder";
import { getDb } from "@/lib/db";

const PLACEMENTS = new Set([
  "auto",
  "top",
  "bottom",
  "left",
  "right",
  "center",
]);

const COMPLETIONS = new Set([
  "button",
  "target_click",
  "event",
  "route_reached",
]);

const EVENT_NAME_PATTERN = /^[A-Za-z0-9_.:-]{1,120}$/;

function flowPath(projectId: string, flowId: string, message: string) {
  return `/dashboard/projects/${projectId}/flows/${flowId}?${message}`;
}

function revalidate(projectId: string, flowId: string) {
  revalidatePath(`/dashboard/projects/${projectId}`);
  revalidatePath(`/dashboard/projects/${projectId}/flows/${flowId}`);
}

/**
 * Step edits are scoped through the flow to the project and the caller's
 * membership in one query, so a guessed step id cannot cross a tenant.
 */
async function stepForUser(input: {
  userId: string;
  projectId: string;
  flowId: string;
  stepId: string;
}) {
  return getDb().flowStep.findFirst({
    where: {
      id: input.stepId,
      flowId: input.flowId,
      flow: {
        projectId: input.projectId,
        project: {
          organization: { memberships: { some: { userId: input.userId } } },
        },
      },
    },
    select: {
      id: true,
      position: true,
      routePattern: true,
      targetSelector: true,
      presentation: true,
    },
  });
}

export async function renameFlow(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const name = String(formData.get("name") ?? "").trim();

  if (!projectId || !flowId) {
    redirect("/dashboard");
  }

  if (name.length === 0 || name.length > 80) {
    redirect(flowPath(projectId, flowId, "error=Name+must+be+1-80+characters"));
  }

  const updated = await getDb().flow.updateMany({
    where: {
      id: flowId,
      projectId,
      project: {
        organization: { memberships: { some: { userId: user.id } } },
      },
    },
    data: { name },
  });

  if (updated.count === 0) {
    redirect(`/dashboard/projects/${projectId}?publish=missing`);
  }

  revalidate(projectId, flowId);
  redirect(flowPath(projectId, flowId, "saved=name"));
}

export async function updateStep(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const stepId = String(formData.get("stepId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const placement = String(formData.get("placement") ?? "auto");
  const showProgress = formData.get("showProgress") === "on";
  const completionType = String(formData.get("completionType") ?? "button");
  const completionEvent = String(formData.get("completionEvent") ?? "").trim();
  const completionRoute = String(formData.get("completionRoute") ?? "").trim();

  if (!projectId || !flowId || !stepId) {
    redirect("/dashboard");
  }

  if (title.length > 120) {
    redirect(flowPath(projectId, flowId, "error=Title+is+too+long"));
  }

  if (body.length > 600) {
    redirect(flowPath(projectId, flowId, "error=Body+is+too+long"));
  }

  if (!PLACEMENTS.has(placement)) {
    redirect(flowPath(projectId, flowId, "error=Unknown+placement"));
  }

  if (!COMPLETIONS.has(completionType)) {
    redirect(flowPath(projectId, flowId, "error=Unknown+completion+rule"));
  }

  if (completionType === "event" && !EVENT_NAME_PATTERN.test(completionEvent)) {
    redirect(
      flowPath(
        projectId,
        flowId,
        "error=An+event+step+needs+an+event+name+like+project_created",
      ),
    );
  }

  const step = await stepForUser({ userId: user.id, projectId, flowId, stepId });

  if (!step) {
    redirect(flowPath(projectId, flowId, "error=Step+not+found"));
  }

  if (completionType === "target_click" && !step.targetSelector) {
    redirect(
      flowPath(
        projectId,
        flowId,
        "error=Click+completion+needs+a+step+with+a+target+element",
      ),
    );
  }

  if (completionType === "route_reached") {
    if (!completionRoute.startsWith("/") || completionRoute.length > 2048) {
      redirect(
        flowPath(
          projectId,
          flowId,
          "error=Route+completion+needs+a+path+starting+with+%2F",
        ),
      );
    }

    if (
      normalizeRoute(completionRoute) === normalizeRoute(step.routePattern)
    ) {
      redirect(
        flowPath(
          projectId,
          flowId,
          "error=The+completion+route+must+differ+from+this+step%27s+route",
        ),
      );
    }
  }

  const existing =
    step.presentation && typeof step.presentation === "object"
      ? (step.presentation as Record<string, unknown>)
      : {};

  await getDb().flowStep.update({
    where: { id: step.id },
    data: {
      title: title.length > 0 ? title : null,
      body: body.length > 0 ? body : null,
      placement,
      completionType,
      completionEvent:
        completionType === "event" ? completionEvent : null,
      completionRoute:
        completionType === "route_reached" ? completionRoute : null,
      presentation: { ...existing, showProgress },
    },
  });

  revalidate(projectId, flowId);
  redirect(flowPath(projectId, flowId, `saved=${stepId}`));
}

export async function deleteStep(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const stepId = String(formData.get("stepId") ?? "");

  if (!projectId || !flowId || !stepId) {
    redirect("/dashboard");
  }

  const step = await stepForUser({ userId: user.id, projectId, flowId, stepId });

  if (!step) {
    redirect(flowPath(projectId, flowId, "error=Step+not+found"));
  }

  const deleted = await deleteStepAndCompact(getDb(), {
    flowId,
    stepId: step.id,
  });

  if (!deleted) {
    redirect(flowPath(projectId, flowId, "error=Step+not+found"));
  }

  revalidate(projectId, flowId);
  redirect(flowPath(projectId, flowId, "saved=deleted"));
}

export async function moveStep(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const stepId = String(formData.get("stepId") ?? "");
  const direction = String(formData.get("direction") ?? "");

  if (!projectId || !flowId || !stepId) {
    redirect("/dashboard");
  }

  if (direction !== "up" && direction !== "down") {
    redirect(flowPath(projectId, flowId, "error=Unknown+direction"));
  }

  const step = await stepForUser({ userId: user.id, projectId, flowId, stepId });

  if (!step) {
    redirect(flowPath(projectId, flowId, "error=Step+not+found"));
  }

  // An edge move is a no-op: the button is disabled in the UI, and a forged
  // request should not create a gap or an error.
  await moveStepWithinFlow(getDb(), {
    flowId,
    stepId: step.id,
    direction,
  });

  revalidate(projectId, flowId);
  redirect(flowPath(projectId, flowId, "saved=order"));
}
