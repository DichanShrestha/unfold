/**
 * Help launcher, manual start and catalog verification.
 *
 * Part 1 exercises the catalog read model against the real database:
 * published-only summaries (no steps/selectors), route suggestions, multi-route
 * guides, environment/project isolation, entitlement/usage gating and launcher
 * event ingestion separate from the flow funnel.
 *
 * Part 2 runs the bundled `@mavcue/sdk` inside happy-dom: automatic start is
 * unchanged, manual start works, a busy guide is never interrupted, replay
 * creates a fresh run, launcher enable/disable/config works, keyboard and SPA
 * suggestion updates work, and launcher starts are attributed in analytics.
 *
 * Build the SDK first with `npm run sdk:build`, then run
 * `npm run verify:launcher` (or `VERIFY_BASE_URL=http://localhost:3100 ...`).
 */
import "dotenv/config";

import { Window } from "happy-dom";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  guideCatalogResponseSchema,
  publishedFlowDefinitionSchema,
  type GuideSummary,
  type PublishedFlowDefinition,
} from "@onboarding/schemas";
import { suggestGuidesForRoute } from "@onboarding/launcher";
import {
  getGuideCatalogForEnvironment,
} from "../src/lib/catalog";
import {
  deliveryCorsHeaders,
  getDeliveryEnvironment,
  isOriginAllowed,
} from "../src/lib/delivery";
import {
  getFlowAnalyticsForProject,
  ingestLauncherEvents,
  ingestRuntimeEvents,
} from "../src/lib/analytics";
import { forgetDeliveryEntitlement } from "../src/lib/billing";
import { getDeliveryState } from "../src/lib/delivery-gate";
import { buildPublishedDefinition } from "../src/lib/publish";
import { pricing } from "../src/lib/pricing";
import { slugify } from "../src/lib/slug";
import { listDraftFlowsForProject } from "../src/lib/tenancy";
import { PrismaClient } from "../src/generated/prisma/client";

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
const appOrigin = "http://localhost:3001";
const otherOrigin = "http://evil.example";

function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) {
    console.log(`  ok  ${label}`);
    return;
  }

  console.error(`  FAIL ${label}`, detail ?? "");
  failures.push(label);
}

async function seedAccount(label: string) {
  const user = await prisma.user.create({
    data: {
      id: `verify_launcher_${run}_${label}`,
      email: `launcher-${label}-${run}@verify.local`,
    },
  });
  const organization = await prisma.organization.create({
    data: {
      name: `Launcher ${label}`,
      slug: `${slugify(`launcher-${label}`)}-${run}`,
      trialEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      memberships: { create: { userId: user.id, role: "OWNER" } },
    },
  });
  const project = await prisma.project.create({
    data: {
      name: "Launcher Target",
      slug: `launcher-target-${label}-${run}`,
      organizationId: organization.id,
      environments: {
        create: [
          { kind: "DEVELOPMENT", allowedOrigins: [appOrigin] },
          { kind: "STAGING", allowedOrigins: [appOrigin] },
          { kind: "PRODUCTION" },
        ],
      },
    },
    include: { environments: true },
  });

  return { user, organization, project };
}

type StepSeed = {
  position: number;
  title: string;
  body?: string;
  routePattern: string;
  routeMatch?: string;
  targetSelector: string;
  completionType?: string;
};

function stepData(steps: StepSeed[]) {
  return steps.map((step) => ({
    position: step.position,
    type: "spotlight_tooltip",
    title: step.title,
    body: step.body ?? null,
    placement: "auto",
    routePattern: step.routePattern,
    routeMatch: step.routeMatch ?? "exact",
    targetSelector: step.targetSelector,
    targetMetadata: { health: "stable", candidates: [] },
    navigationMode: "none",
    navigationUrl: null,
    completionType: step.completionType ?? "button",
    completionEvent: null,
    completionRoute: null,
    presentation: undefined,
  }));
}

async function createPublishedFlow(input: {
  projectId: string;
  name: string;
  description?: string;
  steps: StepSeed[];
  publish?: boolean;
  statusAfterPublish?: "PUBLISHED" | "DRAFT" | "ARCHIVED";
  version?: number;
}) {
  const flow = await prisma.flow.create({
    data: {
      projectId: input.projectId,
      name: input.name,
      description: input.description,
      status: "DRAFT",
      steps: { create: stepData(input.steps) },
    },
    select: { id: true },
  });

  if (input.publish === false) {
    return flow;
  }

  const built = buildPublishedDefinition({
    flowId: flow.id,
    name: input.name,
    description: input.description,
    activationEvent: null,
    version: input.version ?? 1,
    publishedAt: new Date(),
    steps: await prisma.flowStep.findMany({
      where: { flowId: flow.id },
      orderBy: { position: "asc" },
    }),
  });

  if (!built.ok) {
    throw new Error(built.error);
  }

  const version = await prisma.flowVersion.create({
    data: {
      flowId: flow.id,
      version: built.definition.version,
      definition: built.definition,
    },
    select: { id: true },
  });

  await prisma.flow.update({
    where: { id: flow.id },
    data: {
      status: input.statusAfterPublish ?? "PUBLISHED",
      activeVersionId: version.id,
    },
  });

  return flow;
}

const flowASteps: StepSeed[] = [
  {
    position: 0,
    title: "Start on the dashboard",
    body: "The first step.",
    routePattern: "/dashboard",
    targetSelector: "#start",
  },
  {
    position: 1,
    title: "Finish on the dashboard",
    routePattern: "/editor",
    routeMatch: "prefix",
    targetSelector: "#next",
  },
];

const flowBSteps: StepSeed[] = [
  {
    position: 0,
    title: "Review billing",
    routePattern: "/billing",
    targetSelector: "#pay",
  },
];

async function checkCatalogData() {
  console.log("\nCatalog read model and suggestions:");

  const owner = await seedAccount("data");
  const environment = (await prisma.environment.findFirstOrThrow({
    where: { projectId: owner.project.id, kind: "DEVELOPMENT" },
  }));
  const deliveryEnv = (await getDeliveryEnvironment(environment.publicKey))!;

  const flowA = await createPublishedFlow({
    projectId: owner.project.id,
    name: "Getting started",
    description: "Set up your workspace in two steps.",
    steps: flowASteps,
  });
  const flowB = await createPublishedFlow({
    projectId: owner.project.id,
    name: "Billing basics",
    steps: flowBSteps,
  });
  const draft = await createPublishedFlow({
    projectId: owner.project.id,
    name: "Unpublished draft",
    description: "Must not appear.",
    steps: flowASteps,
    publish: false,
  });
  const storedButUnpublished = await createPublishedFlow({
    projectId: owner.project.id,
    name: "Stored version, draft status",
    steps: flowBSteps,
    statusAfterPublish: "DRAFT",
  });

  const catalog = await getGuideCatalogForEnvironment(
    deliveryEnv,
    environment.publicKey,
  );
  const parsedCatalog = guideCatalogResponseSchema.safeParse(catalog);
  check(
    "the catalog matches the lightweight response contract",
    parsedCatalog.success && catalog.guides.length === 2,
    parsedCatalog.success ? catalog.guides : parsedCatalog.error.issues,
  );

  const guideA = catalog.guides.find((guide) => guide.flowId === flowA.id);
  const guideB = catalog.guides.find((guide) => guide.flowId === flowB.id);
  check(
    "a published guide carries title, description, step count, duration and deduplicated routes",
    guideA?.title === "Getting started" &&
      guideA.description === "Set up your workspace in two steps." &&
      guideA.stepCount === 2 &&
      guideA.estimatedMinutes >= 1 &&
      guideA.routes.length === 2 &&
      guideA.routes.some(
        (route) => route.pattern === "/editor" && route.match === "prefix",
      ),
    guideA,
  );

  const serialized = JSON.stringify(catalog);
  check(
    "the catalog contains no step bodies, selectors or target metadata",
    !serialized.includes("selector") &&
      !serialized.includes("#start") &&
      !serialized.includes("The first step.") &&
      !serialized.includes("candidates") &&
      !serialized.includes("\"steps\""),
    serialized,
  );
  check(
    "a flow with no description is valid and omits the field",
    guideB?.description === undefined && guideB?.stepCount === 1,
    guideB,
  );
  check(
    "draft flows and stored versions that are not PUBLISHED are excluded",
    !catalog.guides.some(
      (guide) =>
        guide.flowId === draft.id || guide.flowId === storedButUnpublished.id,
    ),
    catalog.guides.map((guide) => guide.flowId),
  );

  await prisma.flow.update({
    where: { id: flowB.id },
    data: { status: "DRAFT" },
  });
  const afterUnpublish = await getGuideCatalogForEnvironment(
    deliveryEnv,
    environment.publicKey,
  );
  check(
    "unpublishing a guide removes it from the very next catalog read",
    afterUnpublish.guides.length === 1 &&
      afterUnpublish.guides[0]?.flowId === flowA.id,
    afterUnpublish.guides.map((guide) => guide.flowId),
  );
  await prisma.flow.update({
    where: { id: flowB.id },
    data: { status: "PUBLISHED" },
  });
  const afterRepublish = await getGuideCatalogForEnvironment(
    deliveryEnv,
    environment.publicKey,
  );
  check(
    "publishing again makes the guide appear in the catalog",
    afterRepublish.guides.length === 2 &&
      afterRepublish.guides.some((guide) => guide.flowId === flowB.id),
    afterRepublish.guides.map((guide) => guide.flowId),
  );

  const liveVersion = await prisma.flowVersion.findFirstOrThrow({
    where: { flowId: flowA.id },
    orderBy: { version: "desc" },
  });
  const legacyDefinition = {
    ...(liveVersion.definition as Record<string, unknown>),
  };
  delete legacyDefinition.description;
  const publishedParsed = publishedFlowDefinitionSchema.safeParse(
    legacyDefinition,
  );
  check(
    "older published snapshots without a description remain valid",
    publishedParsed.success === true,
    publishedParsed.success ? undefined : publishedParsed.error.issues,
  );

  const summaryBefore = (
    await listDraftFlowsForProject(owner.user.id, owner.project.id)
  ).find((flow) => flow.id === flowA.id);
  check(
    "the editor/Tours summary exposes the published description with no draft changes",
    summaryBefore?.description === "Set up your workspace in two steps." &&
      summaryBefore.hasDraftChanges === false,
    summaryBefore,
  );
  await prisma.flow.update({
    where: { id: flowA.id },
    data: { description: "Updated helper copy after publishing." },
  });
  const summaryChanged = (
    await listDraftFlowsForProject(owner.user.id, owner.project.id)
  ).find((flow) => flow.id === flowA.id);
  check(
    "editing a guide's short description marks unpublished changes until republished",
    summaryChanged?.description === "Updated helper copy after publishing." &&
      summaryChanged.hasDraftChanges === true,
    summaryChanged,
  );
  await prisma.flow.update({
    where: { id: flowA.id },
    data: { description: "Set up your workspace in two steps." },
  });

  const guides: GuideSummary[] = catalog.guides;
  const suggestionsAtDashboard = suggestGuidesForRoute(guides, "/dashboard");
  check(
    "route suggestions put matching guides first and keep every guide",
    suggestionsAtDashboard.suggested[0]?.flowId === flowA.id &&
      suggestionsAtDashboard.suggested.length === 1 &&
      suggestionsAtDashboard.others.some((guide) => guide.flowId === flowB.id) &&
      suggestionsAtDashboard.all.length === 2,
    suggestionsAtDashboard,
  );
  check(
    "a guide with multiple routes is suggested on its later route too",
    suggestGuidesForRoute(guides, "/editor/123").suggested[0]?.flowId ===
      flowA.id,
  );
  check(
    "changing the SPA path changes suggestions without dropping unrelated guides",
    suggestGuidesForRoute(guides, "/billing").suggested[0]?.flowId === flowB.id &&
      suggestGuidesForRoute(guides, "/billing").others[0]?.flowId === flowA.id,
  );
  const none = suggestGuidesForRoute(guides, "/settings/profile");
  check(
    "a route with no matching guide still offers the complete catalog",
    none.suggested.length === 0 && none.others.length === 2,
  );

  console.log("\nCatalog scoping and isolation:");

  const stranger = await seedAccount("stranger");
  const strangerEnvironment = await prisma.environment.findFirstOrThrow({
    where: { projectId: stranger.project.id, kind: "DEVELOPMENT" },
  });
  const strangerDelivery = (await getDeliveryEnvironment(
    strangerEnvironment.publicKey,
  ))!;
  const strangerCatalog = await getGuideCatalogForEnvironment(
    strangerDelivery,
    strangerEnvironment.publicKey,
  );
  check(
    "a key from another project sees none of this project's guides",
    strangerCatalog.guides.length === 0,
  );

  const production = (await prisma.environment.findFirstOrThrow({
    where: { projectId: owner.project.id, kind: "PRODUCTION" },
  }));
  check(
    "the production key is a different environment with its own allow-list",
    production.publicKey !== environment.publicKey &&
      production.allowedOrigins.length === 0 &&
      deliveryEnv.id !== production.id,
  );

  console.log("\nCatalog entitlement and usage gating:");

  const flowRunId = `run-${run}-usage`;
  const usageIngest = await ingestRuntimeEvents({
    environment: deliveryEnv,
    events: [
      {
        eventKey: `${flowRunId}:flow_started`,
        name: "flow_started",
        runId: flowRunId,
        flowId: flowB.id,
        flowVersion: 1,
        anonymousId: `visitor-${run}-usage`,
        route: "/dashboard",
        occurredAt: new Date().toISOString(),
      },
    ],
  });
  check(
    "seeding one event for the usage test succeeds",
    usageIngest.ok && usageIngest.result.accepted === 1,
    usageIngest,
  );

  const savedTrial = owner.organization.trialEndsAt;
  await prisma.organization.update({
    where: { id: owner.organization.id },
    data: { trialEndsAt: new Date(Date.now() - 1000) },
  });
  forgetDeliveryEntitlement(owner.organization.id);
  const pausedCatalog = await getGuideCatalogForEnvironment(
    deliveryEnv,
    environment.publicKey,
  );
  check(
    "an unentitled workspace gets a paused billing catalog with no guides",
    pausedCatalog.paused === "billing" && pausedCatalog.guides.length === 0,
    pausedCatalog,
  );
  await prisma.organization.update({
    where: { id: owner.organization.id },
    data: { trialEndsAt: savedTrial },
  });
  forgetDeliveryEntitlement(owner.organization.id);

  // A fresh workspace avoids the one-minute over-limit cache.
  const usageOwner = await seedAccount("usage");
  const usageEnvironment = await prisma.environment.findFirstOrThrow({
    where: { projectId: usageOwner.project.id, kind: "DEVELOPMENT" },
  });
  const usageDelivery = (await getDeliveryEnvironment(
    usageEnvironment.publicKey,
  ))!;
  const usageFlow = await createPublishedFlow({
    projectId: usageOwner.project.id,
    name: "Usage guide",
    steps: flowBSteps,
  });
  const usageRun = await ingestRuntimeEvents({
    environment: usageDelivery,
    events: [
      {
        eventKey: `${run}:usage-flow-started`,
        name: "flow_started",
        runId: `run-${run}-usage-fresh`,
        flowId: usageFlow.id,
        flowVersion: 1,
        anonymousId: `visitor-${run}-usage-fresh`,
        route: "/billing",
        occurredAt: new Date().toISOString(),
      },
    ],
  });
  const mutablePricing = pricing as unknown as { monthlyActiveUsers: number };
  const savedLimit = mutablePricing.monthlyActiveUsers;
  mutablePricing.monthlyActiveUsers = 1;

  try {
    const usageCatalog = await getGuideCatalogForEnvironment(
      usageDelivery,
      usageEnvironment.publicKey,
    );
    check(
      "reaching the plan's monthly active-user limit pauses catalog delivery with usage",
      usageRun.ok &&
        usageCatalog.paused === "usage" &&
        usageCatalog.guides.length === 0,
      usageCatalog,
    );
  } finally {
    mutablePricing.monthlyActiveUsers = savedLimit;
  }

  console.log("\nAttribution and replay analytics:");

  const now = Date.now();
  const at = (offset: number) => new Date(now + offset * 1000).toISOString();
  const baseEvent = (runId: string, flowId: string) => ({
    runId,
    flowId,
    flowVersion: 1,
    anonymousId: `visitor-${run}`,
    route: "/dashboard",
  });
  const autoRun = `run-${run}-auto`;
  const manualRun = `run-${run}-manual`;
  const launcherRun = `run-${run}-launcher`;
  const replayRun = `run-${run}-replay`;

  const attribution = await ingestRuntimeEvents({
    environment: deliveryEnv,
    events: [
      {
        eventKey: `${autoRun}:start`,
        name: "flow_started",
        source: "automatic",
        occurredAt: at(0),
        ...baseEvent(autoRun, flowA.id),
      },
      {
        eventKey: `${autoRun}:done`,
        name: "flow_completed",
        occurredAt: at(2),
        ...baseEvent(autoRun, flowA.id),
      },
      {
        eventKey: `${manualRun}:start`,
        name: "flow_started",
        source: "manual",
        occurredAt: at(3),
        ...baseEvent(manualRun, flowA.id),
      },
      {
        eventKey: `${launcherRun}:selected`,
        name: "guide_selected",
        source: "launcher",
        occurredAt: at(4),
        ...baseEvent(launcherRun, flowA.id),
      },
      {
        eventKey: `${launcherRun}:start`,
        name: "flow_started",
        source: "launcher",
        occurredAt: at(5),
        ...baseEvent(launcherRun, flowA.id),
      },
      {
        eventKey: `${launcherRun}:step`,
        name: "step_skipped",
        stepId: (await prisma.flowStep.findFirstOrThrow({
          where: { flowId: flowA.id, position: 1 },
        })).id,
        occurredAt: at(6),
        ...baseEvent(launcherRun, flowA.id),
      },
      {
        eventKey: `${launcherRun}:dismissed`,
        name: "flow_dismissed",
        occurredAt: at(7),
        ...baseEvent(launcherRun, flowA.id),
      },
      {
        eventKey: `${replayRun}:start`,
        name: "flow_started",
        source: "manual",
        occurredAt: at(8),
        ...baseEvent(replayRun, flowA.id),
      },
      {
        eventKey: `${replayRun}:done`,
        name: "flow_completed",
        occurredAt: at(9),
        ...baseEvent(replayRun, flowA.id),
      },
    ],
  });
  check(
    "auto, manual and launcher events ingest under distinct run ids",
    attribution.ok && attribution.result.accepted === 9,
    attribution,
  );

  const sources = await prisma.flowRun.findMany({
    where: { id: { in: [autoRun, manualRun, launcherRun, replayRun] } },
    orderBy: { id: "asc" },
    select: { id: true, startSource: true, status: true },
  });
  const sourceById = new Map(sources.map((row) => [row.id, row.startSource]));
  check(
    "flow_runs records automatic, manual and launcher attribution",
    sourceById.get(autoRun) === "automatic" &&
      sourceById.get(manualRun) === "manual" &&
      sourceById.get(launcherRun) === "launcher" &&
      sourceById.get(replayRun) === "manual",
    sources,
  );
  const launcherEvent = await prisma.flowEvent.findUnique({
    where: { eventKey: `${launcherRun}:selected` },
    select: { name: true, runId: true },
  });
  check(
    "guide selection and the launcher run's completion/dismissal are stored",
    launcherEvent?.name === "guide_selected" &&
      sourceById.get(launcherRun) === "launcher" &&
      sources.find((row) => row.id === launcherRun)?.status === "dismissed",
    { launcherEvent, sources },
  );
  const funnel = await getFlowAnalyticsForProject(
    owner.user.id,
    owner.project.id,
    environment.id,
  );
  const live = funnel.find((item) => item.flowId === flowA.id);
  check(
    "the funnel splits starts by source and counts a replay as its own completed run",
    live?.runsStarted === 4 &&
      live?.runsStartedAutomatic === 1 &&
      live?.runsStartedManual === 2 &&
      live?.runsStartedLauncher === 1 &&
      live?.runsCompleted === 2 &&
      live?.runsDismissed === 1,
    live,
  );

  const launcherOpen = await ingestLauncherEvents({
    environment: deliveryEnv,
    events: [
      {
        eventKey: `${run}:launcher-open`,
        name: "launcher_opened",
        route: "/dashboard",
        occurredAt: new Date().toISOString(),
      },
    ],
  });
  const launcherOpenReplay = await ingestLauncherEvents({
    environment: deliveryEnv,
    events: [
      {
        eventKey: `${run}:launcher-open`,
        name: "launcher_opened",
        route: "/dashboard",
        occurredAt: new Date().toISOString(),
      },
    ],
  });
  check(
    "launcher opens are idempotently counted outside the flow funnel",
    launcherOpen.accepted === 1 &&
      launcherOpenReplay.duplicates === 1 &&
      (await prisma.launcherEvent.count({
        where: { eventKey: `${run}:launcher-open` },
      })) === 1 &&
      (await getFlowAnalyticsForProject(
        owner.user.id,
        owner.project.id,
        environment.id,
      )).find((item) => item.flowId === flowA.id)?.runsStarted === 4,
  );

  // HTTP checks only when the dashboard is running (same pattern as other
  // verification scripts).
  const baseUrl = process.env.VERIFY_BASE_URL ?? "http://localhost:3000";
  let serverUp = true;

  try {
    const probe = await fetch(baseUrl, {
      method: "HEAD",
      signal: AbortSignal.timeout(2000),
    });
    if (!probe.ok) serverUp = false;
  } catch {
    serverUp = false;
  }

  if (!serverUp) {
    console.log("\n  --  dashboard not running; skipping catalog HTTP checks");
  } else {
    console.log("\nCatalog and launcher HTTP contract:");

    const catalogUrl = new URL("/api/sdk/catalog", baseUrl);
    catalogUrl.searchParams.set("key", environment.publicKey);
    const allowed = await fetch(catalogUrl, {
      headers: { Origin: appOrigin },
      signal: AbortSignal.timeout(5000),
    });
    const allowedBody = guideCatalogResponseSchema.safeParse(
      await allowed.json(),
    );
    check(
      "an allowed origin gets the catalog with CORS",
      allowed.status === 200 &&
        allowedBody.success &&
        allowedBody.data.guides.length === 2 &&
        allowed.headers.get("access-control-allow-origin") === appOrigin,
      { status: allowed.status, body: allowedBody.success ? allowedBody.data : allowedBody.error.issues },
    );
    check(
      "the HTTP catalog never exposes step definitions or selectors",
      !JSON.stringify(allowedBody.success ? allowedBody.data : {}).includes(
        "selector",
      ),
    );

    const denied = await fetch(catalogUrl, {
      headers: { Origin: otherOrigin },
      signal: AbortSignal.timeout(5000),
    });
    check(
      "another origin gets 403 on the catalog",
      denied.status === 403 &&
        denied.headers.get("access-control-allow-origin") === null,
      denied.status,
    );
    const noOrigin = await fetch(catalogUrl, {
      signal: AbortSignal.timeout(5000),
    });
    check("a catalog request without Origin is refused", noOrigin.status === 403);

    const unknownUrl = new URL("/api/sdk/catalog", baseUrl);
    unknownUrl.searchParams.set("key", `unknown-${run}`);
    const unknown = await fetch(unknownUrl, {
      headers: { Origin: appOrigin },
      signal: AbortSignal.timeout(5000),
    });
    check("an unknown catalog key returns 404", unknown.status === 404);

    const preflight = await fetch(catalogUrl, {
      method: "OPTIONS",
      headers: {
        Origin: appOrigin,
        "Access-Control-Request-Method": "GET",
      },
      signal: AbortSignal.timeout(5000),
    });
    check(
      "catalog preflight succeeds for the allowed origin",
      preflight.status === 204 &&
        preflight.headers.get("access-control-allow-origin") === appOrigin,
      preflight.status,
    );

    const launcherUrl = new URL("/api/sdk/launcher-events", baseUrl);
    launcherUrl.searchParams.set("key", environment.publicKey);
    const launcherOpenEvent = {
      eventKey: `http-launcher-${run}`,
      name: "launcher_opened",
      route: "/dashboard",
      occurredAt: new Date().toISOString(),
    };
    const launcherPost = await fetch(launcherUrl, {
      method: "POST",
      headers: { Origin: appOrigin, "content-type": "application/json" },
      body: JSON.stringify({
        projectKey: environment.publicKey,
        events: [launcherOpenEvent],
      }),
      signal: AbortSignal.timeout(5000),
    });
    const launcherBody = (await launcherPost.json()) as { accepted?: number };
    const launcherReplay = await fetch(launcherUrl, {
      method: "POST",
      headers: { Origin: appOrigin, "content-type": "application/json" },
      body: JSON.stringify({
        projectKey: environment.publicKey,
        events: [launcherOpenEvent],
      }),
      signal: AbortSignal.timeout(5000),
    });
    const launcherReplayBody = (await launcherReplay.json()) as {
      duplicates?: number;
    };
    check(
      "launcher-open events accept once, dedupe on replay and are no-store",
      launcherPost.status === 202 &&
        launcherBody.accepted === 1 &&
        launcherReplay.status === 202 &&
        launcherReplayBody.duplicates === 1 &&
        (launcherPost.headers.get("cache-control") ?? "").includes("no-store"),
      { status: launcherPost.status, launcherBody, launcherReplayBody },
    );
    const launcherDenied = await fetch(launcherUrl, {
      method: "POST",
      headers: { Origin: otherOrigin, "content-type": "application/json" },
      body: JSON.stringify({
        projectKey: environment.publicKey,
        events: [launcherOpenEvent],
      }),
      signal: AbortSignal.timeout(5000),
    });
    check(
      "another origin cannot report a launcher open",
      launcherDenied.status === 403 &&
        launcherDenied.headers.get("access-control-allow-origin") === null,
      launcherDenied.status,
    );
  }

  // Shared cleanup is handled by the caller after DOM scenarios too.
  return {
    owner,
    stranger,
    usageOwner,
    environments: {
      development: environment.publicKey,
      usage: usageEnvironment.publicKey,
    },
  };
}

/* ------------------------------------------------------------ DOM scenarios */

type DomRecord = {
  flows: Array<{ url: string }>;
  catalog: Array<{ url: string }>;
  events: Array<Record<string, unknown>>;
  launcherEvents: Array<Record<string, unknown>>;
  navigate?: (path: string) => void;
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function makeDom(initialPath: string, options: {
  flows: PublishedFlowDefinition[];
  guides: GuideSummary[];
  paused?: "billing" | "usage";
  navigate?: (path: string) => void;
}) {
  const win = new Window({ url: `http://localhost:3001${initialPath}` });
  const record: DomRecord = {
    flows: [],
    catalog: [],
    events: [],
    launcherEvents: [],
  };

  Object.defineProperty(win.navigator, "sendBeacon", {
    value: () => false,
    configurable: true,
  });

  const mockFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url,
    );
    const method = init?.method ?? "GET";

    if (url.pathname === "/api/sdk/flows") {
      record.flows.push({ url: url.toString() });
      return jsonResponse({
        projectKey: url.searchParams.get("key"),
        environment: "development",
        fetchedAt: new Date().toISOString(),
        ...(options.paused ? { paused: options.paused } : {}),
        flows: options.flows,
      });
    }

    if (url.pathname === "/api/sdk/preview") {
      return jsonResponse({
        mode: "preview",
        flow: options.flows[0],
        nextVersion: 2,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
    }

    if (url.pathname === "/api/sdk/catalog") {
      record.catalog.push({ url: url.toString() });
      return jsonResponse({
        projectKey: url.searchParams.get("key"),
        environment: "development",
        fetchedAt: new Date().toISOString(),
        guides: options.guides,
      });
    }

    if (url.pathname === "/api/sdk/events" && method === "POST") {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        events?: Array<Record<string, unknown>>;
      };
      record.events.push(...(body.events ?? []));
      return jsonResponse(
        { accepted: body.events?.length ?? 0, duplicates: 0, rejected: 0 },
        202,
      );
    }

    if (url.pathname === "/api/sdk/launcher-events" && method === "POST") {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        events?: Array<Record<string, unknown>>;
      };
      record.launcherEvents.push(...(body.events ?? []));
      return jsonResponse(
        { accepted: body.events?.length ?? 0, duplicates: 0 },
        202,
      );
    }

    return jsonResponse({ error: "not found" }, 404);
  };

  const applyGlobals = (w: Window) => {
    const anyW = w as unknown as Record<string, unknown>;
    const globals: Record<string, unknown> = {
      window: w,
      document: w.document,
      navigator: w.navigator,
      Node: anyW.Node,
      Element: anyW.Element,
      HTMLElement: anyW.HTMLElement,
      Event: anyW.Event,
      CustomEvent: anyW.CustomEvent,
      KeyboardEvent: anyW.KeyboardEvent,
      MouseEvent: anyW.MouseEvent,
      PointerEvent: anyW.PointerEvent,
      MutationObserver: anyW.MutationObserver,
      fetch: mockFetch,
    };

    for (const [key, value] of Object.entries(globals)) {
      Object.defineProperty(globalThis, key, {
        value,
        configurable: true,
        writable: true,
      });
    }
  };

  applyGlobals(win);

  return {
    win,
    record,
    mockFetch,
    resetPath(path: string) {
      win.history.pushState({}, "", path);
    },
    close() {
      win.close();
    },
  };
}

function hitTarget(win: Window, id: string) {
  const element = win.document.createElement("button");
  element.id = id;
  element.textContent = id;
  win.document.body.appendChild(element);
}

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 2500,
  label = "condition",
): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function settle(ms = 40) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function domFlows() {
  const flowA = publishedFlowDefinitionSchema.parse({
    schemaVersion: 1,
    flowId: `dom-flow-a-${run}`,
    version: 1,
    name: "Guide A",
    description: "Dashboard guide",
    steps: [
      {
        type: "spotlight_tooltip",
        id: "a-step-1",
        title: "A first",
        body: "First body",
        placement: "auto",
        target: {
          route: { pattern: "/dashboard", match: "exact" },
          selector: "#start",
          candidates: [],
          health: "stable",
        },
        presentation: {
          backdrop: "soft",
          showArrow: true,
          showProgress: true,
          dismissible: true,
        },
        completion: { type: "button" },
      },
      {
        type: "spotlight_tooltip",
        id: "a-step-2",
        title: "A second",
        body: "Second body",
        placement: "auto",
        target: {
          route: { pattern: "/dashboard", match: "exact" },
          selector: "#next",
          candidates: [],
          health: "stable",
        },
        presentation: {
          backdrop: "soft",
          showArrow: true,
          showProgress: true,
          dismissible: true,
        },
        completion: { type: "button" },
      },
    ],
    publishedAt: new Date().toISOString(),
  });

  const flowB = publishedFlowDefinitionSchema.parse({
    schemaVersion: 1,
    flowId: `dom-flow-b-${run}`,
    version: 1,
    name: "Guide B",
    description: "Billing guide",
    steps: [
      {
        type: "spotlight_tooltip",
        id: "b-step-1",
        title: "B first",
        placement: "auto",
        target: {
          route: { pattern: "/billing", match: "exact" },
          selector: "#pay",
          candidates: [],
          health: "stable",
        },
        presentation: {
          backdrop: "soft",
          showArrow: true,
          showProgress: true,
          dismissible: true,
        },
        completion: { type: "button" },
      },
    ],
    publishedAt: new Date().toISOString(),
  });

  const guides: GuideSummary[] = [
    {
      flowId: flowA.flowId,
      title: flowA.name,
      description: "Dashboard guide",
      version: 1,
      stepCount: 2,
      routes: [{ pattern: "/dashboard", match: "exact" }],
      estimatedMinutes: 1,
      publishedAt: flowA.publishedAt,
    },
    {
      flowId: flowB.flowId,
      title: flowB.name,
      description: "Billing guide",
      version: 1,
      stepCount: 1,
      routes: [{ pattern: "/billing", match: "exact" }],
      estimatedMinutes: 1,
      publishedAt: flowB.publishedAt,
    },
  ];

  return { flowA, flowB, guides };
}

async function flushEvents(rec: DomRecord, win: Window) {
  win.dispatchEvent(new win.Event("pagehide"));
  await settle(80);
}

async function checkDom() {
  console.log("\nSDK runtime / launcher DOM behaviour:");
  const { install } = await import("@mavcue/sdk");
  const { flowA, flowB, guides } = domFlows();
  const apiOrigin = "http://localhost:3100";
  const projectKey = "pk_launcher_verify";

  // Scenario 1: automatic start is unchanged, manual start arbitrates and
  // replay creates a fresh run that does not auto-restart on reload.
  {
    const dom = makeDom("/dashboard", {
      flows: [flowA, flowB],
      guides,
      navigate: (path) => {
        dom.win.history.pushState({}, "", path);
      },
    });
    const { win, record } = dom;
    const doc = win.document as unknown as Document;
    hitTarget(win, "start");
    hitTarget(win, "next");

    const handle = install({
      apiOrigin,
      projectKey,
      preview: false,
      picker: false,
      launcher: { label: "Need a hand?" },
    });

    try {
      await waitFor(
        () => doc.querySelector(".mvc-card") !== null,
        2500,
        "auto-started card",
      );
      check(
        "an eligible route still auto-starts the first matching tour",
        doc
          .querySelector(".mvc-card .mvc-flow-name")
          ?.textContent === "Guide A",
      );

      const trigger = doc.querySelector<HTMLButtonElement>(".mvl-trigger");
      check(
        "the launcher is injected by default with configured label and position",
        Boolean(trigger) &&
          trigger?.textContent?.includes("Need a hand?") === true &&
          trigger?.getAttribute("aria-label") === "Need a hand?" &&
          doc.querySelector<HTMLElement>(".mvl-root")?.dataset
            .position === "bottom-right",
        trigger?.textContent,
      );

      const missing = await handle.start(`missing-guide-${run}`);
      check(
        "manual start of a missing or unpublished guide returns not_found",
        missing.ok === false && missing.reason === "not_found",
        missing,
      );

      const busy = await handle.start(flowB.flowId);
      check(
        "manual start refuses a different guide while a tour is active",
        busy.ok === false &&
          busy.reason === "busy" &&
          busy.activeFlowId === flowA.flowId &&
          doc
            .querySelector(".mvc-card .mvc-flow-name")
            ?.textContent === "Guide A",
        busy,
      );

      // Launcher busy feedback: click the non-suggested guide while A is active.
      trigger?.click();
      await waitFor(
        () => doc.querySelector(".mvl-panel")?.hasAttribute("hidden") === false,
        1500,
        "launcher panel",
      );
      await waitFor(
        () => doc.querySelectorAll(".mvl-guide").length === 2,
        1500,
        "launcher guides",
      );
      const guideBButton = Array.from(
        doc.querySelectorAll<HTMLButtonElement>(".mvl-guide"),
      ).find((button) => button.dataset.flowId === flowB.flowId);
      guideBButton?.click();
      await waitFor(
        () =>
          (doc.querySelector(".mvl-error[role='alert']")
            ?.textContent ?? "").includes("Finish the guide"),
        1500,
        "launcher busy error",
      );
      check(
        "the launcher never interrupts an active tour and explains why",
        doc
          .querySelector(".mvc-card .mvc-flow-name")
          ?.textContent === "Guide A",
      );
      doc
        .querySelector<HTMLButtonElement>(".mvl-close")
        ?.click();

      // Finish Guide A: Next then Finish.
      const clickButton = (label: string) => {
        const button = Array.from(
          doc.querySelectorAll<HTMLButtonElement>(".mvc-btn"),
        ).find((item) => item.textContent === label);
        if (!button) throw new Error(`missing button ${label}`);
        button.click();
      };
      clickButton("Next");
      await settle();
      clickButton("Finish");
      await settle();
      check(
        "finishing the tour removes its card",
        doc.querySelector(".mvc-card") === null,
      );

      const replay = await handle.start(flowA.flowId);
      check(
        "manual start replays a completed guide as a fresh run",
        replay.ok === true &&
          replay.replayed === true &&
          doc.querySelector(".mvc-card") !== null,
        replay,
      );
      await flushEvents(record, win);
      const flowAStarts = record.events.filter(
        (event) =>
          event.name === "flow_started" && event.flowId === flowA.flowId,
      );
      check(
        "auto and replay starts are attributed separately with distinct run ids",
        flowAStarts.length === 2 &&
          flowAStarts[0]?.source === "automatic" &&
          flowAStarts[1]?.source === "manual" &&
          flowAStarts[0]?.runId !== flowAStarts[1]?.runId,
        flowAStarts,
      );
      const replayCompleted = record.events.filter(
        (event) =>
          event.name === "flow_completed" &&
          event.runId === flowAStarts[1]?.runId,
      );
      check(
        "original automatic run events are preserved beside the replay events",
        record.events.some(
          (event) =>
            event.name === "flow_completed" &&
            event.runId === flowAStarts[0]?.runId,
        ) && replayCompleted.length === 0,
        record.events,
      );

      // Finish replay, then dismiss a replay and ensure it can be started
      // fresh again without losing the earlier runs.
      clickButton("Next");
      await settle();
      clickButton("Finish");
      await settle();

      const replayDismiss = await handle.start(flowA.flowId);
      check(
        "manual start after completion replays as a fresh run for dismissal",
        replayDismiss.ok === true && replayDismiss.replayed === true,
        replayDismiss,
      );
      doc.querySelector<HTMLButtonElement>(".mvc-close")?.click();
      await settle();
      check(
        "dismissing a replayed guide closes it",
        win.document.querySelector(".mvc-card") === null,
      );
      await flushEvents(record, win);
      const dismissedRunId = record.events.find(
        (event) =>
          event.name === "flow_dismissed" && event.flowId === flowA.flowId,
      )?.runId;
      const dismissedStart = record.events.find(
        (event) =>
          event.name === "flow_started" && event.runId === dismissedRunId,
      );
      check(
        "a dismissed guide records flow_dismissed with its manual start source",
        Boolean(dismissedRunId) && dismissedStart?.source === "manual",
        { dismissedRunId, dismissedStart },
      );

      const replayAfterDismiss = await handle.start(flowA.flowId);
      check(
        "explicit start replays a dismissed guide as another fresh run",
        replayAfterDismiss.ok === true &&
          replayAfterDismiss.replayed === true &&
          win.document.querySelector(".mvc-card") !== null,
        replayAfterDismiss,
      );

      // Finish the final replay, then simulate a reload in the same tab
      // storage.
      clickButton("Next");
      await settle();
      clickButton("Finish");
      await settle();
      await flushEvents(record, win);
      handle.destroy();

      const second = install({
        apiOrigin,
        projectKey,
        preview: false,
        picker: false,
        launcher: false,
      });
      try {
        await waitFor(() => record.flows.length >= 2, 1500, "reload flows");
        await settle(80);
        check(
          "a completed/replayed guide never auto-restarts after a reload",
          doc.querySelector(".mvc-card") === null,
        );
        check(
          "launcher: false injects neither the button nor launcher styles",
          doc.querySelector(".mvl-root") === null &&
            doc.getElementById("mavcue-launcher-styles") === null,
        );
      } finally {
        second.destroy();
      }
    } finally {
      handle.destroy();
      dom.close();
    }
  }

  // Scenario 2: launcher catalog, suggestions updating on SPA navigation,
  // keyboard navigation, start attribution and replay from the launcher.
  {
    const navigations: string[] = [];
    const launcherEvents: string[] = [];
    const dom = makeDom("/reports", {
      flows: [flowA, flowB],
      guides,
      navigate: (path) => {
        navigations.push(path);
        dom.win.history.pushState({}, "", path);
        // Simulate Next.js committing a route change.
        dom.win.document.body.appendChild(
          dom.win.document.createElement("span"),
        );
      },
    });
    const { win, record } = dom;
    const doc = win.document as unknown as Document;
    hitTarget(win, "start");
    hitTarget(win, "next");
    hitTarget(win, "pay");

    const handle = install({
      apiOrigin,
      projectKey,
      preview: false,
      picker: false,
      navigate: (path) => {
        navigations.push(path);
        win.history.pushState({}, "", path);
        doc.body.appendChild(doc.createElement("span"));
      },
      launcher: {
        position: "top-left",
        label: "Help center",
        title: "How can we help?",
      },
      onLauncherEvent: (event) => launcherEvents.push(event.name),
    });

    try {
      await waitFor(() => record.flows.length >= 1, 1500, "initial flows");
      await settle();
      check(
        "a non-matching route auto-starts nothing",
        doc.querySelector(".mvc-card") === null,
      );
      check(
        "launcher config applies position, button label and panel heading",
        doc.querySelector<HTMLElement>(".mvl-root")?.dataset
          .position === "top-left" &&
          doc.querySelector(".mvl-trigger-label")?.textContent ===
            "Help center" &&
          doc.querySelector(".mvl-title")?.textContent ===
            "How can we help?",
      );

      const trigger = doc.querySelector<HTMLButtonElement>(".mvl-trigger")!;
      const panel = doc.querySelector<HTMLElement>(".mvl-panel")!;
      trigger.click();
      await waitFor(
        () => record.catalog.length >= 1 && doc.querySelectorAll(".mvl-guide").length === 2,
        1500,
        "launcher catalog",
      );
      check(
        "opening the launcher fetches the lightweight catalog and reports launcher_opened",
        launcherEvents[0] === "launcher_opened" &&
          record.launcherEvents.some(
            (event) =>
              event.name === "launcher_opened" && event.route === "/reports",
          ) &&
          panel.getAttribute("aria-expanded") === null &&
          trigger.getAttribute("aria-expanded") === "true",
        { launcherEvents, record: record.launcherEvents },
      );
      check(
        "the launcher labels step count and estimated duration and offers all guides on no match",
        doc
          .querySelector(".mvl-guide-meta")
          ?.textContent?.includes("step") === true &&
          doc
            .querySelector(".mvl-guide-meta")
            ?.textContent?.includes("min") === true &&
          doc.querySelector(".mvl-note")?.textContent?.includes(
            "No guides match this page",
          ) === true,
      );

      // Keyboard: Escape closes and returns focus to trigger.
      trigger.focus();
      doc.dispatchEvent(
        new win.KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
        }) as unknown as Event,
      );
      check(
        "Escape closes the launcher and returns focus to the Help button",
        panel.hasAttribute("hidden") &&
          trigger.getAttribute("aria-expanded") === "false" &&
          doc.activeElement === trigger,
      );

      // Reopen; arrow navigation moves between guide buttons.
      handle.openLauncher();
      await waitFor(() => doc.querySelectorAll(".mvl-guide").length === 2, 1500, "reopen");
      const guidesNow = Array.from(
        doc.querySelectorAll<HTMLButtonElement>(".mvl-guide"),
      );
      doc.dispatchEvent(
        new win.KeyboardEvent("keydown", {
          key: "ArrowDown",
          bubbles: true,
          cancelable: true,
        }) as unknown as Event,
      );
      check(
        "ArrowDown moves focus into the guide list",
        doc.activeElement === guidesNow[0],
        doc.activeElement?.className,
      );

      // Tab focus trap from the last focusable to the close button.
      const focusables = Array.from(
        panel.querySelectorAll<HTMLButtonElement>("button"),
      );
      const lastFocusable = focusables[focusables.length - 1]!;
      lastFocusable.focus();
      doc.dispatchEvent(
        new win.KeyboardEvent("keydown", {
          key: "Tab",
          bubbles: true,
          cancelable: true,
        }) as unknown as Event,
      );
      check(
        "Tab is trapped inside the open launcher",
        doc.activeElement === focusables[0],
      );

      // SPA route change updates suggestions while the panel is open.
      win.history.pushState({}, "", "/dashboard");
      doc.body.appendChild(doc.createElement("span"));
      await waitFor(
        () =>
          doc.querySelector(".mvl-section-title")?.textContent ===
          "Suggested for this page",
        1500,
        "SPA suggestion update",
      );
      check(
        "suggestions update on SPA navigation and put the matching guide first",
        doc.querySelector(".mvl-guide")?.getAttribute("data-flow-id") ===
          flowA.flowId &&
          doc.querySelector(".mvl-section-title")?.textContent ===
            "Suggested for this page",
      );
      check(
        "an open launcher suppresses automatic starts during SPA navigation",
        doc.querySelector(".mvc-card") === null,
      );

      // Click the suggested guide: panel closes before tour render and the
      // runtime starts it with source=launcher.
      const firstGuide = doc.querySelector<HTMLButtonElement>(".mvl-guide")!;
      firstGuide.click();
      await waitFor(
        () => doc.querySelector(".mvc-card") !== null,
        2000,
        "launcher-started tour",
      );
      await settle(80);
      check(
        "selecting a guide closes the launcher before rendering the tour",
        panel.hasAttribute("hidden") &&
          trigger.getAttribute("aria-expanded") === "false",
      );
      check(
        "the launcher reports guide_selected with the route it came from",
        launcherEvents.includes("guide_selected"),
        launcherEvents,
      );
      await flushEvents(record, win);
      const startEvent = record.events.find(
        (event) => event.name === "flow_started",
      );
      const selectionEvent = record.events.find(
        (event) => event.name === "guide_selected",
      );
      check(
        "launcher starts carry source=launcher and a guide_selected event",
        startEvent?.source === "launcher" &&
          selectionEvent?.flowId === flowA.flowId &&
          selectionEvent?.runId === startEvent?.runId,
        { startEvent, selectionEvent },
      );

      handle.destroy();
      check(
        "destroy removes the launcher trigger and styles",
        doc.querySelector(".mvl-root") === null &&
          doc.getElementById("mavcue-launcher-styles") === null,
      );
    } finally {
      handle.destroy();
      dom.close();
    }
  }

  // Scenario 3: launcher manual start with navigation to another route.
  {
    const navigations: string[] = [];
    const dom = makeDom("/reports", {
      flows: [flowA, flowB],
      guides,
    });
    const { win, record } = dom;
    const doc = win.document as unknown as Document;
    hitTarget(win, "start");
    hitTarget(win, "next");
    const handle = install({
      apiOrigin,
      projectKey,
      preview: false,
      picker: false,
      navigate: (path) => {
        navigations.push(path);
        win.history.pushState({}, "", path);
        doc.body.appendChild(doc.createElement("span"));
      },
    });
    try {
      await waitFor(() => record.flows.length >= 1, 1500, "flows");
      handle.openLauncher();
      await waitFor(
        () => win.document.querySelector(".mvl-panel")?.hasAttribute("hidden") === false,
        1500,
        "openLauncher",
      );
      handle.closeLauncher();
      check(
        "openLauncher and closeLauncher control the injected help panel",
        win.document.querySelector(".mvl-panel")?.hasAttribute("hidden") === true &&
          win.document
            .querySelector(".mvl-trigger")
            ?.getAttribute("aria-expanded") === "false",
      );
      const result = await handle.start(flowA.flowId);
      check(
        "start() from another route drives the host navigate hook for a multi-route guide",
        result.ok === true &&
          navigations.includes("/dashboard") &&
          win.location.pathname === "/dashboard",
        { result, navigations },
      );
      await waitFor(
        () => doc.querySelector(".mvc-card") !== null,
        2000,
        "cross-route card",
      );
      await flushEvents(record, win);
      check(
        "the cross-route manual start is attributed as manual",
        record.events.some(
          (event) =>
            event.name === "flow_started" && event.source === "manual",
        ),
        record.events,
      );
    } finally {
      handle.destroy();
      dom.close();
    }
  }

  // Scenario 4: preview mode never injects the launcher or allows a manual
  // live start, and paused delivery explains an unavailable guide.
  {
    const { flowA, guides } = domFlows();
    const previewDom = makeDom(
      "/dashboard#onboarding_preview=preview-token",
      { flows: [flowA], guides },
    );
    const previewHandle = install({
      apiOrigin,
      projectKey,
      preview: true,
      picker: false,
    });
    try {
      const previewStart = await previewHandle.start(flowA.flowId);
      check(
        "preview mode injects no launcher and refuses manual live starts",
        previewHandle.mode === "preview" &&
          previewDom.win.document.querySelector(".mvl-root") === null &&
          previewStart.ok === false &&
          previewStart.reason === "preview_mode",
        { previewStart, mode: previewHandle.mode },
      );
    } finally {
      previewHandle.destroy();
      previewDom.close();
    }

    const pausedDom = makeDom("/billing", {
      flows: [],
      guides: [],
      paused: "usage",
    });
    const pausedHandle = install({
      apiOrigin,
      projectKey,
      picker: false,
      launcher: false,
    });
    try {
      await waitFor(
        () => pausedDom.record.flows.length >= 1,
        1500,
        "paused flows",
      );
      const pausedStart = await pausedHandle.start(flowA.flowId);
      check(
        "a paused workspace reports a guide as unavailable instead of throwing",
        pausedStart.ok === false && pausedStart.reason === "unavailable",
        pausedStart,
      );
    } finally {
      pausedHandle.destroy();
      pausedDom.close();
    }
  }

  // Scenario 5: excluded routes stay completely inert (no fetches, launcher,
  // styles or tour), and SPA navigation restores the runtime and launcher on
  // allowed routes and hides them again when returning to an excluded route.
  {
    const dom = makeDom("/", {
      flows: [flowA, flowB],
      guides,
    });
    const { win, record } = dom;
    const doc = win.document as unknown as Document;
    hitTarget(win, "start");
    hitTarget(win, "next");
    hitTarget(win, "pay");
    const handle = install({
      apiOrigin,
      projectKey,
      preview: false,
      picker: false,
      excludeRoutes: ["/", "/blog/**", { pattern: "/pricing", match: "prefix" }],
    });

    try {
      await settle(120);
      check(
        "an excluded route skips flows, catalog, launcher, styles and tours",
        record.flows.length === 0 &&
          record.catalog.length === 0 &&
          doc.querySelector(".mvl-root") === null &&
          doc.querySelector(".mvc-card") === null &&
          doc.getElementById("mavcue-launcher-styles") === null &&
          doc.getElementById("mavcue-runtime-styles") === null,
        { flows: record.flows.length, catalog: record.catalog.length },
      );

      const blocked = await handle.start(flowA.flowId);
      check(
        "manual start on an excluded route refuses with excluded_route",
        blocked.ok === false && blocked.reason === "excluded_route",
        blocked,
      );

      handle.openLauncher();
      check(
        "openLauncher on an excluded route injects nothing",
        doc.querySelector(".mvl-root") === null &&
          doc.querySelector(".mvl-panel") === null,
      );

      win.history.pushState({}, "", "/dashboard");
      doc.body.appendChild(doc.createElement("span"));
      await waitFor(
        () => record.flows.length >= 1 && doc.querySelector(".mvc-card") !== null,
        2500,
        "runtime after leaving excluded route",
      );
      await waitFor(
        () => doc.querySelector(".mvl-root") !== null,
        1500,
        "launcher after leaving excluded route",
      );
      check(
        "leaving an excluded route restores flows, launcher and automatic tour",
        doc.getElementById("mavcue-launcher-styles") !== null &&
          doc.getElementById("mavcue-runtime-styles") !== null &&
          doc
            .querySelector(".mvc-card .mvc-flow-name")
            ?.textContent === "Guide A",
      );

      const flowsBeforeExcluded = record.flows.length;
      win.history.pushState({}, "", "/pricing/plans");
      doc.body.appendChild(doc.createElement("span"));
      await waitFor(
        () =>
          doc.querySelector(".mvl-root") === null &&
          doc.querySelector(".mvc-card") === null,
        1500,
        "hide on prefix-excluded route",
      );
      check(
        "navigating into a rule-excluded route removes the launcher and active tour",
        doc.querySelector(".mvc-pill") === null &&
          doc.getElementById("mavcue-launcher-styles") === null &&
          record.flows.length === flowsBeforeExcluded,
        {
          pill: doc.querySelector(".mvc-pill")?.textContent,
          launcherStyles: doc.getElementById("mavcue-launcher-styles") !== null,
        },
      );

      win.history.pushState({}, "", "/blog/post-1");
      doc.body.appendChild(doc.createElement("span"));
      await settle(120);
      check(
        "a glob-excluded route keeps the launcher and tour absent without fetching",
        doc.querySelector(".mvl-root") === null &&
          doc.querySelector(".mvc-card") === null &&
          record.flows.length === flowsBeforeExcluded,
      );

      win.history.pushState({}, "", "/billing");
      doc.body.appendChild(doc.createElement("span"));
      await waitFor(
        () => doc.querySelector(".mvl-root") !== null,
        1500,
        "launcher restored on allowed route",
      );
      check(
        "an allowed route with no matching tour still mounts the launcher",
        doc.querySelector(".mvc-card") === null &&
          doc.getElementById("mavcue-launcher-styles") !== null,
      );

      doc.querySelector<HTMLButtonElement>(".mvl-trigger")?.click();
      await waitFor(
        () =>
          record.catalog.length >= 1 &&
          doc.querySelectorAll(".mvl-guide").length === 2,
        1500,
        "catalog after returning to allowed route",
      );
      check(
        "the launcher catalog loads only after returning to an allowed route",
        record.catalog.length === 1,
        record.catalog,
      );
    } finally {
      handle.destroy();
      dom.close();
    }
  }
}

async function main() {
  const savedBillingKey = process.env.DODO_PAYMENTS_API_KEY;
  const savedBillingProduct = process.env.DODO_PAYMENTS_PRODUCT_ID;
  process.env.DODO_PAYMENTS_API_KEY = "verify-dummy-key";
  process.env.DODO_PAYMENTS_PRODUCT_ID = "verify-dummy-product";

  let seeded:
    | Awaited<ReturnType<typeof checkCatalogData>>
    | undefined;

  try {
    seeded = await checkCatalogData();
    await checkDom();
  } finally {
    if (savedBillingKey === undefined) delete process.env.DODO_PAYMENTS_API_KEY;
    else process.env.DODO_PAYMENTS_API_KEY = savedBillingKey;
    if (savedBillingProduct === undefined)
      delete process.env.DODO_PAYMENTS_PRODUCT_ID;
    else process.env.DODO_PAYMENTS_PRODUCT_ID = savedBillingProduct;

    if (seeded) {
      const ids = [
        seeded.owner.organization.id,
        seeded.stranger.organization.id,
        seeded.usageOwner.organization.id,
      ];
      await prisma.organization.deleteMany({ where: { id: { in: ids } } });
      const userIds = [
        seeded.owner.user.id,
        seeded.stranger.user.id,
        seeded.usageOwner.user.id,
      ];
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }

    await prisma.$disconnect();
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} launcher check(s) failed.`);
    process.exit(1);
  }

  console.log("\nAll launcher checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
