"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { normalizeRoute } from "@onboarding/schemas";
import type { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { deleteStepAndCompact, moveStepWithinFlow } from "@/lib/builder";
import { getDb } from "@/lib/db";
import { createPreviewSession } from "@/lib/preview";
import { getRequestOrigin } from "@/lib/request-origin";
import { expectedStamp, stepIsStale } from "@/lib/stale";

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

function flowPath(
  projectId: string,
  flowId: string,
  message: string,
  hash?: string,
) {
  // The timestamp remounts the toast even when the same message appears twice
  // in a row, such as deleting two steps back to back.
  return `/dashboard/projects/${projectId}/flows/${flowId}?${message}&t=${Date.now()}${
    hash ? `#${hash}` : ""
  }`;
}

function revalidate(projectId: string, flowId: string) {
  revalidatePath(`/dashboard/projects/${projectId}`);
  revalidatePath(`/dashboard/projects/${projectId}/flows/${flowId}`);
}

const STALE_STEP =
  "error=This+step+changed+in+another+tab.+Reload+and+edit+it+again.";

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
      updatedAt: true,
    },
  });
}

export async function renameFlow(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const expectedName = String(formData.get("expectedName") ?? "");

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
      // Renaming is guarded by the name the editor rendered, not by
      // `updatedAt`: publishing also touches the flow row and must not make
      // an unrelated rename look stale.
      ...(expectedName ? { name: expectedName } : {}),
      project: {
        organization: { memberships: { some: { userId: user.id } } },
      },
    },
    data: { name },
  });

  if (updated.count === 0) {
    redirect(
      flowPath(
        projectId,
        flowId,
        "error=This+flow+changed+in+another+tab.+Reload+and+rename+it+again.",
      ),
    );
  }

  revalidate(projectId, flowId);
  redirect(flowPath(projectId, flowId, "saved=name"));
}

/**
 * Mints a short-lived capability for the draft and returns the app URL for it.
 * It deliberately does not redirect: the caller opens a new tab so the editor
 * stays put, and a failed popup can fall back to a normal navigation.
 */
export async function openPreview(input: {
  projectId: string;
  flowId: string;
}): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const user = await requireUser();
  const projectId = input.projectId;
  const flowId = input.flowId;

  if (!projectId || !flowId) {
    return { ok: false, error: "Flow not found." };
  }

  const session = await createPreviewSession({
    userId: user.id,
    projectId,
    flowId,
    dashboardOrigin: await getRequestOrigin(),
  });

  if (!session) {
    return {
      ok: false,
      error: "Add your app's origin on Install before previewing the draft.",
    };
  }

  return { ok: true, url: session.demoUrl };
}

type StepFormValues = {
  title: string;
  body: string;
  placement: string;
  showProgress: boolean;
  completionType: string;
  completionEvent: string;
  completionRoute: string;
};

type StepForBulkSave = {
  id: string;
  position: number;
  routePattern: string;
  targetSelector: string | null;
  title: string | null;
  body: string | null;
  placement: string;
  completionType: string;
  completionEvent: string | null;
  completionRoute: string | null;
  presentation: unknown;
  updatedAt: Date;
};

class StaleBulkSaveError extends Error {}

function readStepForm(formData: FormData, index: number): StepFormValues {
  return {
    title: String(formData.get(`title_${index}`) ?? "").trim(),
    body: String(formData.get(`body_${index}`) ?? "").trim(),
    placement: String(formData.get(`placement_${index}`) ?? "auto"),
    showProgress: formData
      .getAll(`showProgress_${index}`)
      .includes("true"),
    completionType: String(
      formData.get(`completionType_${index}`) ?? "button",
    ),
    completionEvent: String(
      formData.get(`completionEvent_${index}`) ?? "",
    ).trim(),
    completionRoute: String(
      formData.get(`completionRoute_${index}`) ?? "",
    ).trim(),
  };
}

/** The same rules the publish builder enforces, reported against a step number. */
function validateStepValues(
  values: StepFormValues,
  step: StepForBulkSave,
  stepNumber: number,
): string | null {
  if (values.title.length > 120) {
    return `Step ${stepNumber}: title is too long.`;
  }

  if (values.body.length > 600) {
    return `Step ${stepNumber}: body is too long.`;
  }

  if (!PLACEMENTS.has(values.placement)) {
    return `Step ${stepNumber}: unknown placement.`;
  }

  if (!COMPLETIONS.has(values.completionType)) {
    return `Step ${stepNumber}: unknown completion rule.`;
  }

  if (
    values.completionType === "event" &&
    !EVENT_NAME_PATTERN.test(values.completionEvent)
  ) {
    return `Step ${stepNumber}: an event step needs an event name like project_created.`;
  }

  if (values.completionType === "target_click" && !step.targetSelector) {
    return `Step ${stepNumber}: click completion needs a target element.`;
  }

  if (values.completionType === "route_reached") {
    if (
      !values.completionRoute.startsWith("/") ||
      values.completionRoute.length > 2048
    ) {
      return `Step ${stepNumber}: route completion needs a path starting with /.`;
    }

    if (
      normalizeRoute(values.completionRoute) ===
      normalizeRoute(step.routePattern)
    ) {
      return `Step ${stepNumber}: the completion route must differ from the step route.`;
    }
  }

  return null;
}

/**
 * Saves every step in one transaction.
 *
 * The old editor posted one form per step, which meant a page with six steps
 * was six separate round trips and a partial save could leave the draft in a
 * mixed state. This action reads the whole form, validates it first, and then
 * writes only rows whose values actually changed. Every row carries the
 * `updatedAt` stamp the editor rendered, so a tab that lost the race cannot
 * overwrite newer edits.
 */
export async function saveAllSteps(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const stepCount = Number(formData.get("stepCount") ?? 0);

  if (!projectId || !flowId) {
    redirect("/dashboard");
  }

  if (
    !Number.isInteger(stepCount) ||
    stepCount < 1 ||
    stepCount > 200
  ) {
    redirect(flowPath(projectId, flowId, "error=Nothing+to+save"));
  }

  const flow = await getDb().flow.findFirst({
    where: {
      id: flowId,
      projectId,
      project: {
        organization: { memberships: { some: { userId: user.id } } },
      },
    },
    select: {
      id: true,
      steps: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          position: true,
          routePattern: true,
          targetSelector: true,
          title: true,
          body: true,
          placement: true,
          completionType: true,
          completionEvent: true,
          completionRoute: true,
          presentation: true,
          updatedAt: true,
        },
      },
    },
  });

  if (!flow) {
    redirect(flowPath(projectId, flowId, "error=Flow+not+found"));
  }

  if (flow.steps.length !== stepCount) {
    redirect(
      flowPath(
        projectId,
        flowId,
        "error=The+steps+changed+in+another+tab.+Reload+and+edit+them+again.",
        "flow-steps",
      ),
    );
  }

  const changes: Array<{
    id: string;
    stamp: Date | undefined;
    data: {
      title: string | null;
      body: string | null;
      placement: string;
      completionType: string;
      completionEvent: string | null;
      completionRoute: string | null;
      presentation: Prisma.InputJsonValue;
    };
  }> = [];

  for (let index = 0; index < flow.steps.length; index += 1) {
    const step = flow.steps[index] as StepForBulkSave;
    const submittedId = String(formData.get(`stepId_${index}`) ?? "");
    const expectedUpdatedAt = String(
      formData.get(`expectedUpdatedAt_${index}`) ?? "",
    );

    if (submittedId !== step.id || stepIsStale(step, expectedUpdatedAt)) {
      redirect(
        flowPath(
          projectId,
          flowId,
          STALE_STEP,
          "flow-steps",
        ),
      );
    }

    const values = readStepForm(formData, index);
    const error = validateStepValues(values, step, index + 1);

    if (error) {
      redirect(
        flowPath(
          projectId,
          flowId,
          `error=${encodeURIComponent(error)}`,
          "flow-steps",
        ),
      );
    }

    const presentation =
      step.presentation && typeof step.presentation === "object"
        ? (step.presentation as Record<string, unknown>)
        : {};
    const currentShowProgress = presentation.showProgress !== false;
    const completionEvent =
      values.completionType === "event" ? values.completionEvent : null;
    const completionRoute =
      values.completionType === "route_reached"
        ? values.completionRoute
        : null;

    const changed =
      (values.title || null) !== step.title ||
      (values.body || null) !== step.body ||
      values.placement !== step.placement ||
      values.completionType !== step.completionType ||
      completionEvent !== step.completionEvent ||
      completionRoute !== step.completionRoute ||
      values.showProgress !== currentShowProgress;

    if (!changed) {
      continue;
    }

    changes.push({
      id: step.id,
      stamp: expectedStamp(expectedUpdatedAt),
      data: {
        title: values.title || null,
        body: values.body || null,
        placement: values.placement,
        completionType: values.completionType,
        completionEvent,
        completionRoute,
        presentation: {
          ...presentation,
          showProgress: values.showProgress,
        } as Prisma.InputJsonValue,
      },
    });
  }

  if (changes.length === 0) {
    revalidate(projectId, flowId);
    redirect(flowPath(projectId, flowId, "saved=none", "flow-steps"));
  }

  try {
    await getDb().$transaction(async (transaction) => {
      for (const change of changes) {
        const updated = await transaction.flowStep.updateManyAndReturn({
          where: {
            id: change.id,
            ...(change.stamp ? { updatedAt: change.stamp } : {}),
          },
          data: change.data,
          select: { id: true },
        });

        if (updated.length === 0) {
          throw new StaleBulkSaveError();
        }
      }

      // Deletions and additions touch the flow row; touching it on a bulk save
      // keeps the "draft is ahead of the live version" check reliable.
      await transaction.flow.update({
        where: { id: flow.id },
        data: { updatedAt: new Date() },
      });
    });
  } catch (error) {
    if (error instanceof StaleBulkSaveError) {
      redirect(
        flowPath(
          projectId,
          flowId,
          "error=One+or+more+steps+changed+in+another+tab.+Reload+and+edit+them+again.",
          "flow-steps",
        ),
      );
    }

    throw error;
  }

  revalidate(projectId, flowId);
  redirect(flowPath(projectId, flowId, "saved=all", "flow-steps"));
}

export async function deleteStep(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const stepId = String(formData.get("stepId") ?? "");
  const expectedUpdatedAt = String(formData.get("expectedUpdatedAt") ?? "");

  if (!projectId || !flowId || !stepId) {
    redirect("/dashboard");
  }

  const step = await stepForUser({ userId: user.id, projectId, flowId, stepId });

  if (!step) {
    redirect(flowPath(projectId, flowId, "error=Step+not+found"));
  }

  if (stepIsStale(step, expectedUpdatedAt)) {
    redirect(flowPath(projectId, flowId, STALE_STEP));
  }

  const deleted = await deleteStepAndCompact(getDb(), {
    flowId,
    stepId: step.id,
  });

  if (!deleted) {
    redirect(flowPath(projectId, flowId, "error=Step+not+found"));
  }

  await getDb().flow.update({
    where: { id: flowId },
    data: { updatedAt: new Date() },
  });

  revalidate(projectId, flowId);
  redirect(flowPath(projectId, flowId, "saved=deleted"));
}

export async function moveStep(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const stepId = String(formData.get("stepId") ?? "");
  const direction = String(formData.get("direction") ?? "");
  const expectedUpdatedAt = String(formData.get("expectedUpdatedAt") ?? "");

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

  if (stepIsStale(step, expectedUpdatedAt)) {
    redirect(flowPath(projectId, flowId, STALE_STEP));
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
