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
import { stepIsStale } from "@/lib/stale";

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

export async function saveFlowDetails(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const expectedName = String(formData.get("expectedName") ?? "");
  const hasExpectedDescription = formData.has("expectedDescription");
  const expectedDescription = String(
    formData.get("expectedDescription") ?? "",
  ).trim();

  if (!projectId || !flowId) {
    redirect("/dashboard");
  }

  if (name.length === 0 || name.length > 80) {
    redirect(flowPath(projectId, flowId, "error=Name+must+be+1-80+characters"));
  }

  if (description.length > 280) {
    redirect(
      flowPath(
        projectId,
        flowId,
        "error=Description+must+be+280+characters+or+fewer",
      ),
    );
  }

  const updated = await getDb().flow.updateMany({
    where: {
      id: flowId,
      projectId,
      // Renaming is guarded by the values the editor rendered, not by
      // `updatedAt`: publishing also touches the flow row and must not make
      // an unrelated save look stale.
      ...(expectedName ? { name: expectedName } : {}),
      ...(hasExpectedDescription
        ? { description: expectedDescription || null }
        : {}),
      project: {
        organization: { memberships: { some: { userId: user.id } } },
      },
    },
    data: { name, description: description || null },
  });

  if (updated.count === 0) {
    redirect(
      flowPath(
        projectId,
        flowId,
        "error=This+flow+changed+in+another+tab.+Reload+and+edit+it+again.",
      ),
    );
  }

  revalidate(projectId, flowId);
  redirect(flowPath(projectId, flowId, "saved=details"));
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
  label: string;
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
  label: string | null;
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

function readStepForm(
  formData: FormData,
  stepKey: string,
  legacyIndex: number,
  existingLabel: string | null,
): StepFormValues {
  // New forms key inputs by step id, so reordering the form does not rename
  // fields. Fall back to the old index-keyed fields for a tab left open
  // across a deploy.
  const keyed = formData.has(`title_${stepKey}`);
  const value = (name: string) =>
    String(
      formData.get(
        keyed ? `${name}_${stepKey}` : `${name}_${legacyIndex}`,
      ) ?? "",
    ).trim();
  const showProgress = formData
    .getAll(keyed ? `showProgress_${stepKey}` : `showProgress_${legacyIndex}`)
    .includes("true");

  return {
    label: keyed ? value("label") : (existingLabel ?? "").trim(),
    title: value("title"),
    body: value("body"),
    placement: value("placement") || "auto",
    showProgress,
    completionType: value("completionType") || "button",
    completionEvent: value("completionEvent"),
    completionRoute: value("completionRoute"),
  };
}

/** The same rules the publish builder enforces, reported against a step number. */
function validateStepValues(
  values: StepFormValues,
  step: StepForBulkSave,
  stepNumber: number,
): string | null {
  if (values.label.length > 80) {
    return `Step ${stepNumber}: label is too long.`;
  }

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
          label: true,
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

  const stepsById = new Map(
    flow.steps.map((step) => [step.id, step as StepForBulkSave]),
  );
  const order: string[] = [];
  const stamps = new Map<string, string>();
  const submitted = new Set<string>();

  for (let index = 0; index < stepCount; index += 1) {
    const submittedId = String(formData.get(`stepId_${index}`) ?? "");
    const expectedUpdatedAt = String(
      formData.get(`expectedUpdatedAt_${index}`) ?? "",
    );

    if (!stepsById.has(submittedId) || submitted.has(submittedId)) {
      redirect(flowPath(projectId, flowId, STALE_STEP, "flow-steps"));
    }

    submitted.add(submittedId);
    order.push(submittedId);
    stamps.set(submittedId, expectedUpdatedAt);
  }

  const changes: Array<{
    id: string;
    data: {
      label: string | null;
      title: string | null;
      body: string | null;
      placement: string;
      completionType: string;
      completionEvent: string | null;
      completionRoute: string | null;
      presentation: Prisma.InputJsonValue;
    };
  }> = [];
  let orderChanged = false;

  for (let index = 0; index < order.length; index += 1) {
    const step = stepsById.get(order[index]!)!;
    const expectedUpdatedAt = stamps.get(step.id) ?? "";

    if (stepIsStale(step, expectedUpdatedAt)) {
      redirect(
        flowPath(
          projectId,
          flowId,
          STALE_STEP,
          "flow-steps",
        ),
      );
    }

    const values = readStepForm(formData, step.id, index, step.label);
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

    if (index !== step.position) {
      orderChanged = true;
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
      (values.label || null) !== step.label ||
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
      data: {
        label: values.label || null,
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

  if (changes.length === 0 && !orderChanged) {
    revalidate(projectId, flowId);
    redirect(flowPath(projectId, flowId, "saved=none", "flow-steps"));
  }

  try {
    await getDb().$transaction(async (transaction) => {
      // Re-check every stamp inside the transaction so a save that raced
      // another tab cannot reorder or overwrite newer rows.
      const current = await transaction.flowStep.findMany({
        where: { flowId: flow.id },
        select: { id: true, position: true, updatedAt: true },
      });

      if (current.length !== order.length) {
        throw new StaleBulkSaveError();
      }

      const currentById = new Map(current.map((row) => [row.id, row]));

      for (const id of order) {
        const row = currentById.get(id);

        if (!row || stepIsStale(row, stamps.get(id) ?? "")) {
          throw new StaleBulkSaveError();
        }
      }

      if (orderChanged) {
        // Two-phase renumbering: move every row to a unique negative
        // position first, then to its final slot, so the (flow, position)
        // unique constraint never collides mid-swap.
        for (let index = 0; index < order.length; index += 1) {
          await transaction.flowStep.update({
            where: { id: order[index]! },
            data: { position: -(index + 1) },
          });
        }

        for (let index = 0; index < order.length; index += 1) {
          await transaction.flowStep.update({
            where: { id: order[index]! },
            data: { position: index },
          });
        }
      }

      for (const change of changes) {
        await transaction.flowStep.update({
          where: { id: change.id },
          data: change.data,
        });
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
