/**
 * Milestone 5 draft-ordering check.
 *
 * Seeds a flow with three steps and exercises the same helpers the builder
 * actions use: swap with the unique (flow_id, position) constraint, edge no-op,
 * delete-and-compact, and refusing a step that belongs to another flow.
 *
 * Run with: npm run verify:builder
 */
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { deleteStepAndCompact, moveStepWithinFlow } from "../src/lib/builder";
import { buildPublishedDefinition } from "../src/lib/publish";
import { slugify } from "../src/lib/slug";
import { expectedStamp, stepIsStale } from "../src/lib/stale";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL is not set. Add it to apps/web/.env first.");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const run = Date.now().toString(36);
const failures: string[] = [];

function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) {
    console.log(`  ok  ${label}`);
    return;
  }

  console.error(`  FAIL ${label}`, detail ?? "");
  failures.push(label);
}

async function order(flowId: string) {
  const steps = await prisma.flowStep.findMany({
    where: { flowId },
    orderBy: { position: "asc" },
    select: { id: true, position: true, title: true, targetSelector: true },
  });

  return steps;
}

async function main() {
  console.log("\nSeeding a builder flow…");

  const user = await prisma.user.create({
    data: { id: `verify_builder_${run}`, email: `builder-${run}@verify.local` },
  });
  const organization = await prisma.organization.create({
    data: {
      name: `Builder ${run}`,
      slug: `${slugify(`builder-${run}`)}-${run}`,
      memberships: { create: { userId: user.id, role: "OWNER" } },
    },
  });
  const project = await prisma.project.create({
    data: {
      name: "Builder target",
      slug: `builder-target-${run}`,
      organizationId: organization.id,
    },
    select: { id: true },
  });
  const flow = await prisma.flow.create({
    data: {
      projectId: project.id,
      name: "Ordered tour",
      steps: {
        create: ["a", "b", "c"].map((label, position) => ({
          position,
          type: "spotlight_tooltip",
          title: label.toUpperCase(),
          routePattern: "/",
          targetSelector: `[data-tour="${label}"]`,
        })),
      },
    },
    select: { id: true },
  });
  const other = await prisma.flow.create({
    data: {
      projectId: project.id,
      name: "Other tour",
      steps: {
        create: [
          {
            position: 0,
            type: "spotlight_tooltip",
            title: "Other",
            routePattern: "/",
            targetSelector: '[data-tour="other"]',
          },
        ],
      },
    },
    select: { id: true, steps: { select: { id: true } } },
  });

  const [a, b, c] = await order(flow.id);
  check(
    "the seeded flow starts a, b, c at 0, 1, 2",
    a?.position === 0 && b?.position === 1 && c?.position === 2,
    { a, b, c },
  );

  console.log("\nReordering:");

  const movedUp = await moveStepWithinFlow(prisma, {
    flowId: flow.id,
    stepId: b!.id,
    direction: "up",
  });
  const afterUp = await order(flow.id);
  check(
    "moving a step up swaps it and keeps contiguous positions",
    movedUp &&
      afterUp.map((step) => step.title).join(",") === "B,A,C" &&
      afterUp.every((step, index) => step.position === index),
    afterUp,
  );

  const atTop = await moveStepWithinFlow(prisma, {
    flowId: flow.id,
    stepId: b!.id,
    direction: "up",
  });
  check(
    "moving the first step up is a no-op",
    atTop === false &&
      (await order(flow.id)).map((step) => step.title).join(",") === "B,A,C",
  );

  const movedDown = await moveStepWithinFlow(prisma, {
    flowId: flow.id,
    stepId: b!.id,
    direction: "down",
  });
  check(
    "moving it back down restores the original order",
    movedDown &&
      (await order(flow.id)).map((step) => step.title).join(",") === "A,B,C",
  );

  const atBottom = await moveStepWithinFlow(prisma, {
    flowId: flow.id,
    stepId: c!.id,
    direction: "down",
  });
  check(
    "moving the last step down is a no-op",
    atBottom === false &&
      (await order(flow.id)).map((step) => step.title).join(",") === "A,B,C",
  );

  const foreignFlow = await moveStepWithinFlow(prisma, {
    flowId: other.id,
    stepId: b!.id,
    direction: "up",
  });
  check(
    "a step cannot be moved through another flow id",
    foreignFlow === false && (await order(other.id)).length === 1,
  );

  console.log("\nDeleting:");

  const deleted = await deleteStepAndCompact(prisma, {
    flowId: flow.id,
    stepId: b!.id,
  });
  const afterDelete = await order(flow.id);
  check(
    "deleting the middle step closes the gap",
    deleted &&
      afterDelete.map((step) => step.title).join(",") === "A,C" &&
      afterDelete.every((step, index) => step.position === index),
    afterDelete,
  );

  const duplicatePositions = await prisma.flowStep.groupBy({
    by: ["flowId", "position"],
    where: { flowId: flow.id },
    _count: { _all: true },
  });
  check(
    "no duplicate positions remain",
    duplicatePositions.every((item) => item._count._all === 1),
    duplicatePositions,
  );

  const deletedAgain = await deleteStepAndCompact(prisma, {
    flowId: flow.id,
    stepId: b!.id,
  });
  check("deleting an already-deleted step reports no change", deletedAgain === false);

  console.log("\nCompletion rules:");

  const draftStep = (overrides: Record<string, unknown> = {}) => ({
    id: "step-1",
    position: 0,
    type: "spotlight_tooltip",
    title: "Title",
    body: null,
    placement: "auto",
    routePattern: "/",
    routeMatch: "exact",
    targetSelector: '[data-tour="target"]',
    targetMetadata: { health: "stable" },
    navigationMode: "none",
    navigationUrl: null,
    completionType: "button",
    completionEvent: null,
    completionRoute: null,
    presentation: {},
    ...overrides,
  });

  const build = (steps: ReturnType<typeof draftStep>[]) =>
    buildPublishedDefinition({
      flowId: flow.id,
      name: "Completion contract",
      activationEvent: null,
      version: 1,
      publishedAt: new Date("2026-01-01T00:00:00.000Z"),
      steps,
    });

  const clickBuilt = build([draftStep({ completionType: "target_click" })]);
  check(
    "a target-click step publishes with its rule",
    clickBuilt.ok && clickBuilt.definition.steps[0]?.completion.type === "target_click",
    clickBuilt,
  );

  const eventBuilt = build([
    draftStep({ completionType: "event", completionEvent: "project_created" }),
  ]);
  check(
    "an event step publishes the event name",
    eventBuilt.ok &&
      eventBuilt.definition.steps[0]?.completion.eventName === "project_created",
    eventBuilt,
  );

  const eventMissing = build([draftStep({ completionType: "event" })]);
  check(
    "an event step without a name is rejected",
    !eventMissing.ok && eventMissing.error.includes("eventName"),
    eventMissing,
  );

  const routeBuilt = build([
    draftStep({
      completionType: "route_reached",
      completionRoute: "/projects/new",
    }),
  ]);
  check(
    "a route step publishes the destination",
    routeBuilt.ok &&
      routeBuilt.definition.steps[0]?.completion.route === "/projects/new",
    routeBuilt,
  );

  const routeMissing = build([draftStep({ completionType: "route_reached" })]);
  check(
    "a route step without a path is rejected",
    !routeMissing.ok && routeMissing.error.includes("completion.route"),
    routeMissing,
  );

  const routeSame = build([
    draftStep({ completionType: "route_reached", completionRoute: "/" }),
  ]);
  check(
    "a route step cannot complete on its own route",
    !routeSame.ok && routeSame.error.includes("completion.route"),
    routeSame,
  );

  const clickNoTarget = build([
    draftStep({
      type: "welcome_modal",
      targetSelector: null,
      completionType: "target_click",
    }),
  ]);
  check(
    "click completion needs a target element",
    !clickNoTarget.ok && clickNoTarget.error.includes("completion.type"),
    clickNoTarget,
  );

  const presentationBuilt = build([
    draftStep({
      presentation: {
        backdrop: "strong",
        showArrow: false,
        showProgress: false,
        dismissible: false,
      },
    }),
  ]);
  const presentation = presentationBuilt.ok
    ? presentationBuilt.definition.steps[0]?.presentation
    : undefined;
  check(
    "presentation settings survive publishing",
    presentation?.backdrop === "strong" &&
      presentation.showArrow === false &&
      presentation.showProgress === false &&
      presentation.dismissible === false,
    presentation,
  );

  console.log("\nConcurrency guard:");

  const guarded = await prisma.flowStep.findFirstOrThrow({
    where: { flowId: flow.id, position: 0 },
    select: { id: true, title: true, updatedAt: true },
  });

  check(
    "a stamp read from the row is not stale",
    !stepIsStale(guarded, guarded.updatedAt.toISOString()),
  );
  check(
    "a malformed stamp is treated as stale, not ignored",
    stepIsStale(guarded, "not-a-date"),
  );

  // A form rendered before the current save. Using a fixed offset keeps the
  // check deterministic instead of depending on two writes landing in
  // different milliseconds.
  const earlierStamp = new Date(Date.now() - 60_000);
  check(
    "a stamp from an earlier render is stale",
    stepIsStale(guarded, earlierStamp.toISOString()),
  );

  // The action's compare-and-swap: the stamp is part of the write, so a form
  // that lost the race cannot overwrite the winner even if its read passed.
  const lostRace = await prisma.flowStep.updateMany({
    where: {
      id: guarded.id,
      updatedAt: expectedStamp(earlierStamp.toISOString()),
    },
    data: { title: "Overwritten by the stale form" },
  });
  check("a stale compare-and-swap affects zero rows", lostRace.count === 0);

  const wonRace = await prisma.flowStep.updateMany({
    where: {
      id: guarded.id,
      updatedAt: expectedStamp(guarded.updatedAt.toISOString()),
    },
    data: { title: "Saved by the fresh form" },
  });
  const afterRace = await prisma.flowStep.findFirstOrThrow({
    where: { id: guarded.id },
    select: { title: true },
  });
  check(
    "a fresh compare-and-swap affects one row and keeps that value",
    wonRace.count === 1 && afterRace.title === "Saved by the fresh form",
    { wonRace, afterRace },
  );

  console.log("\nCleaning up…");
  await prisma.organization.deleteMany({ where: { id: organization.id } });
  await prisma.user.deleteMany({ where: { id: user.id } });

  await prisma.$disconnect();

  if (failures.length > 0) {
    console.error(`\n${failures.length} builder check(s) failed.`);
    process.exit(1);
  }

  console.log("\nAll builder checks passed.");
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
