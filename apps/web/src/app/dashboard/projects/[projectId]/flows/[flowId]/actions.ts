"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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

  const step = await stepForUser({ userId: user.id, projectId, flowId, stepId });

  if (!step) {
    redirect(flowPath(projectId, flowId, "error=Step+not+found"));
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
