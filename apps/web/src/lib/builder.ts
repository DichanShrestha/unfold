import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";

/**
 * Draft step ordering.
 *
 * `flow_steps` has a unique `(flow_id, position)` constraint, so a swap cannot
 * be two plain updates. The moved row is parked on `-1`, which no real step
 * uses, and then the two rows exchange positions in one transaction.
 */

export async function moveStepWithinFlow(
  db: PrismaClient,
  input: {
    flowId: string;
    stepId: string;
    direction: "up" | "down";
  },
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const steps = await tx.flowStep.findMany({
      where: { flowId: input.flowId },
      orderBy: { position: "asc" },
      select: { id: true, position: true },
    });

    const index = steps.findIndex((step) => step.id === input.stepId);
    const targetIndex = input.direction === "up" ? index - 1 : index + 1;
    const moved = steps[index];
    const other = steps[targetIndex];

    if (!moved || !other) {
      return false;
    }

    await tx.flowStep.update({
      where: { id: moved.id },
      data: { position: -1 },
    });
    await tx.flowStep.update({
      where: { id: other.id },
      data: { position: moved.position },
    });
    await tx.flowStep.update({
      where: { id: moved.id },
      data: { position: other.position },
    });

    return true;
  });
}

/**
 * Deletes a draft step and closes the gap, so positions stay 0..n-1. Walking
 * ascending is safe: every new position is lower than the old one, and the
 * unique constraint therefore never sees a duplicate.
 */
export async function deleteStepAndCompact(
  db: PrismaClient,
  input: { flowId: string; stepId: string },
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const deleted = await tx.flowStep.deleteMany({
      where: { id: input.stepId, flowId: input.flowId },
    });

    if (deleted.count === 0) {
      return false;
    }

    const remaining = await tx.flowStep.findMany({
      where: { flowId: input.flowId },
      orderBy: { position: "asc" },
      select: { id: true, position: true },
    });

    for (const [index, step] of remaining.entries()) {
      if (step.position !== index) {
        await tx.flowStep.update({
          where: { id: step.id },
          data: { position: index },
        });
      }
    }

    return true;
  });
}
