/**
 * Milestone 3 delivery check.
 *
 * Seeds a project with published flows against the real database, then
 * exercises the same helpers the delivery API uses: environment lookup by
 * public key, exact-origin authorization, latest-version selection, draft
 * immutability after publish, and skipping malformed snapshots.
 *
 * If the dashboard is running on :3000 it also checks the HTTP contract
 * (status, CORS headers, preflight and unknown keys). That section is skipped,
 * not failed, when the server is not up.
 *
 * Run with: npm run verify:delivery
 */
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { publishedFlowsResponseSchema, flowRunStateSchema } from "@onboarding/schemas";
import {
  canStartFlow,
  completeRun,
  matchRoute,
  pauseRun,
  resumeRun,
} from "@onboarding/runtime";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  deliveryCorsHeaders,
  eventsCorsHeaders,
  getDeliveryEnvironment,
  getPublishedFlows,
  isOriginAllowed,
} from "../src/lib/delivery";
import {
  getFlowAnalyticsForProject,
  ingestRuntimeEvents,
} from "../src/lib/analytics";
import type { RuntimeAnalyticsEvent } from "@onboarding/schemas";
import { buildPublishedDefinition } from "../src/lib/publish";
import { forgetDeliveryEntitlement } from "../src/lib/billing";
import { pricing } from "../src/lib/pricing";
import { getDeliveryState } from "../src/lib/delivery-gate";
import { slugify } from "../src/lib/slug";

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
const allowedOrigin = "http://localhost:3001";
const otherOrigin = "http://evil.example";

function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) {
    console.log(`  ok  ${label}`);
    return;
  }

  console.error(`  FAIL ${label}`, detail ?? "");
  failures.push(label);
}

async function seedAccount(email: string) {
  const user = await prisma.user.create({
    data: { id: `verify_delivery_${run}_${email}`, email },
  });

  const organization = await prisma.organization.create({
    data: {
      name: `Delivery ${email}`,
      slug: `${slugify(`delivery-${email}`)}-${run}`,
      memberships: { create: { userId: user.id, role: "OWNER" } },
    },
  });

  const project = await prisma.project.create({
    data: {
      name: "Delivery Target",
      slug: `delivery-target-${run}`,
      organizationId: organization.id,
      environments: {
        create: [
          { kind: "DEVELOPMENT", allowedOrigins: [allowedOrigin] },
          { kind: "STAGING" },
          { kind: "PRODUCTION" },
        ],
      },
    },
    include: { environments: true },
  });

  return { user, organization, project };
}

const steps = [
  {
    position: 0,
    type: "spotlight_tooltip",
    title: "Create a project",
    body: "Start here.",
    placement: "auto",
    routePattern: "/",
    routeMatch: "exact",
    targetSelector: '[data-tour="create-project"]',
    targetMetadata: {
      health: "stable",
      candidates: [
        {
          selector: '[data-tour="create-project"]',
          strategy: "test_attribute",
          score: 88,
          unique: true,
          matchCount: 1,
        },
      ],
    },
    navigationMode: "none",
    navigationUrl: null,
    completionType: "target_click",
    completionEvent: null,
    completionRoute: null,
    presentation: undefined,
  },
  {
    position: 1,
    type: "spotlight_tooltip",
    title: "Submit the form",
    body: "Then create it.",
    placement: "auto",
    routePattern: "/projects/new",
    routeMatch: "exact",
    targetSelector: '[data-tour="create-project-submit"]',
    targetMetadata: { health: "stable", candidates: [] },
    navigationMode: "none",
    navigationUrl: null,
    completionType: "event",
    completionEvent: "project_created",
    completionRoute: null,
    presentation: undefined,
  },
];

async function publish(
  flowId: string,
  version: number,
  name: string,
  { activate = true }: { activate?: boolean } = {},
) {
  const flow = await prisma.flow.findUniqueOrThrow({
    where: { id: flowId },
    select: {
      id: true,
      name: true,
      activationEvent: true,
      steps: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          position: true,
          type: true,
          title: true,
          body: true,
          placement: true,
          routePattern: true,
          routeMatch: true,
          targetSelector: true,
          targetMetadata: true,
          navigationMode: true,
          navigationUrl: true,
          completionType: true,
          completionEvent: true,
          completionRoute: true,
          presentation: true,
        },
      },
    },
  });

  const built = buildPublishedDefinition({
    flowId,
    name,
    activationEvent: flow.activationEvent,
    version,
    publishedAt: new Date(),
    steps: flow.steps,
  });

  if (!built.ok) {
    throw new Error(built.error);
  }

  const created = await prisma.flowVersion.create({
    data: { flowId, version, definition: built.definition },
    select: { id: true },
  });

  if (activate) {
    await prisma.flow.update({
      where: { id: flowId },
      data: { status: "PUBLISHED", activeVersionId: created.id },
    });
  }

  return built.definition;
}

async function checkHttp(
  publicKey: string,
  flowId: string,
  flowVersion: number,
) {
  const base = process.env.VERIFY_BASE_URL ?? "http://localhost:3000";

  try {
    const probe = await fetch(base, {
      method: "HEAD",
      signal: AbortSignal.timeout(2500),
    });

    if (!probe.ok) {
      throw new Error(`status ${probe.status}`);
    }
  } catch {
    console.log("  --  dashboard not running; skipping HTTP checks");
    return;
  }

  const endpoint = new URL("/api/sdk/flows", base);
  endpoint.searchParams.set("key", publicKey);

  const allowed = await fetch(endpoint, {
    headers: { Origin: allowedOrigin },
    signal: AbortSignal.timeout(5000),
  });
  const body = publishedFlowsResponseSchema.safeParse(await allowed.json());

  check(
    "an allowed origin gets 200 with a CORS grant",
    allowed.status === 200 &&
      allowed.headers.get("access-control-allow-origin") === allowedOrigin,
    { status: allowed.status, acao: allowed.headers.get("access-control-allow-origin") },
  );
  check(
    "the response matches the published-flows contract",
    body.success === true && body.data?.flows.length === 1,
    body.success ? body.data.flows.length : body.error.issues,
  );
  check(
    "the response is origin-varied and privately cacheable",
    (allowed.headers.get("vary") ?? "").includes("Origin") &&
      (allowed.headers.get("cache-control") ?? "").includes("max-age"),
    allowed.headers.get("vary"),
  );

  const denied = await fetch(endpoint, {
    headers: { Origin: otherOrigin },
    signal: AbortSignal.timeout(5000),
  });
  check(
    "another origin gets 403 without a CORS grant",
    denied.status === 403 &&
      denied.headers.get("access-control-allow-origin") === null,
    { status: denied.status, acao: denied.headers.get("access-control-allow-origin") },
  );

  const anonymous = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
  check(
    "a request with no Origin is refused",
    anonymous.status === 403,
    anonymous.status,
  );

  const preflight = await fetch(endpoint, {
    method: "OPTIONS",
    headers: {
      Origin: allowedOrigin,
      "Access-Control-Request-Method": "GET",
    },
    signal: AbortSignal.timeout(5000),
  });
  check(
    "preflight from the allowed origin succeeds with CORS headers",
    preflight.status === 204 &&
      preflight.headers.get("access-control-allow-origin") === allowedOrigin,
    preflight.status,
  );

  const unknown = await fetch(
    (() => {
      const url = new URL("/api/sdk/flows", base);
      url.searchParams.set("key", `unknown-${run}`);
      return url;
    })(),
    { headers: { Origin: allowedOrigin }, signal: AbortSignal.timeout(5000) },
  );
  check("an unknown key returns 404", unknown.status === 404, unknown.status);

  console.log("\nEvent HTTP contract:");

  const eventsEndpoint = new URL("/api/sdk/events", base);
  eventsEndpoint.searchParams.set("key", publicKey);
  const httpEvent = {
    eventKey: `${run}:http-event`,
    name: "flow_started" as const,
    runId: `${run}:http-run`,
    flowId,
    flowVersion,
    anonymousId: `visitor-${run}-http`,
    route: "/",
    occurredAt: new Date().toISOString(),
  };

  const eventsPreflight = await fetch(eventsEndpoint, {
    method: "OPTIONS",
    headers: {
      Origin: allowedOrigin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type",
    },
    signal: AbortSignal.timeout(5000),
  });
  check(
    "event preflight from the allowed origin succeeds",
    eventsPreflight.status === 204 &&
      eventsPreflight.headers.get("access-control-allow-origin") ===
        allowedOrigin,
    eventsPreflight.status,
  );

  const accepted = await fetch(eventsEndpoint, {
    method: "POST",
    headers: { Origin: allowedOrigin, "content-type": "application/json" },
    body: JSON.stringify({ projectKey: publicKey, events: [httpEvent] }),
    signal: AbortSignal.timeout(5000),
  });
  const acceptedBody = (await accepted.json()) as {
    accepted?: number;
    duplicates?: number;
  };
  check(
    "an allowed origin can report an event",
    accepted.status === 202 &&
      acceptedBody.accepted === 1 &&
      accepted.headers.get("access-control-allow-origin") === allowedOrigin,
    { status: accepted.status, body: acceptedBody },
  );

  const replay = await fetch(eventsEndpoint, {
    method: "POST",
    headers: { Origin: allowedOrigin, "content-type": "application/json" },
    body: JSON.stringify({ projectKey: publicKey, events: [httpEvent] }),
    signal: AbortSignal.timeout(5000),
  });
  const replayBody = (await replay.json()) as { duplicates?: number };
  check(
    "replaying over HTTP is deduplicated",
    replay.status === 202 && replayBody.duplicates === 1,
    { status: replay.status, body: replayBody },
  );

  const eventsDenied = await fetch(eventsEndpoint, {
    method: "POST",
    headers: { Origin: otherOrigin, "content-type": "application/json" },
    body: JSON.stringify({ projectKey: publicKey, events: [httpEvent] }),
    signal: AbortSignal.timeout(5000),
  });
  check(
    "another origin cannot report events",
    eventsDenied.status === 403 &&
      eventsDenied.headers.get("access-control-allow-origin") === null,
    eventsDenied.status,
  );

  check(
    "event responses are not cacheable",
    (accepted.headers.get("cache-control") ?? "").includes("no-store"),
    accepted.headers.get("cache-control"),
  );
}

async function main() {
  console.log("\nSeeding a delivery project…");

  const owner = await seedAccount(`owner-${run}@verify.local`);
  const publicKey =
    owner.project.environments.find((item) => item.kind === "DEVELOPMENT")
      ?.publicKey ?? "";

  const flow = await prisma.flow.create({
    data: {
      projectId: owner.project.id,
      name: "Delivery tour",
      status: "PUBLISHED",
      steps: { create: steps },
    },
    select: { id: true },
  });

  console.log("\nAuthorization:");

  const environment = await getDeliveryEnvironment(publicKey);
  check(
    "a public key resolves to its environment and project",
    environment?.projectId === owner.project.id &&
      environment.kind === "DEVELOPMENT",
    environment,
  );
  check(
    "the recorded origin is allowed and any other origin is not",
    environment !== null &&
      isOriginAllowed(environment, allowedOrigin) === true &&
      isOriginAllowed(environment, otherOrigin) === false &&
      isOriginAllowed(environment, null) === false,
  );
  check(
    "an unknown key does not resolve",
    (await getDeliveryEnvironment(`unknown-${run}`)) === null,
  );
  check(
    "CORS is granted only for an allowed origin",
    deliveryCorsHeaders(allowedOrigin)["access-control-allow-origin"] ===
      allowedOrigin &&
      deliveryCorsHeaders(null)["access-control-allow-origin"] === undefined,
  );

  const otherEnvironment = owner.project.environments.find(
    (item) => item.kind === "STAGING",
  );
  check(
    "a different environment has its own, stricter allow-list",
    otherEnvironment !== undefined && otherEnvironment.allowedOrigins.length === 0,
  );

  console.log("\nPublished snapshots:");

  const first = await publish(flow.id, 1, "Delivery tour");
  check(
    "publishing produces a validated, versioned snapshot",
    first.version === 1 && first.steps.length === 2,
    first,
  );

  check(
    "completion rules survive publishing",
    first.steps[0]?.completion.type === "target_click" &&
      first.steps[1]?.completion.type === "event" &&
      first.steps[1]?.completion.eventName === "project_created",
    first.steps.map((step) => step.completion),
  );

  const served = await getPublishedFlows(publicKey);
  check(
    "the delivery API serves exactly the published flow",
    served?.length === 1 && served[0]?.flowId === flow.id,
    served,
  );
  check(
    "the served snapshot carries those rules",
    served?.[0]?.steps[0]?.completion.type === "target_click" &&
      served?.[0]?.steps[1]?.completion.eventName === "project_created",
    served?.[0]?.steps.map((step) => step.completion),
  );

  const stored = await prisma.flowVersion.findFirstOrThrow({
    where: { flowId: flow.id, version: 1 },
    select: { definition: true },
  });
  const snapshotBefore = JSON.stringify(stored.definition);

  await prisma.flowStep.updateMany({
    where: { flowId: flow.id, position: 0 },
    data: { title: "Changed after publish" },
  });

  const storedAfterDraftEdit = await prisma.flowVersion.findFirstOrThrow({
    where: { flowId: flow.id, version: 1 },
    select: { definition: true },
  });
  check(
    "editing the draft does not mutate the published snapshot",
    JSON.stringify(storedAfterDraftEdit.definition) === snapshotBefore,
  );

  const servedAfterDraftEdit = await getPublishedFlows(publicKey);
  check(
    "delivery still serves the snapshot, not the edited draft",
    servedAfterDraftEdit?.[0]?.steps[0]?.title === "Create a project",
    servedAfterDraftEdit?.[0]?.steps[0]?.title,
  );

  const second = await publish(flow.id, 2, "Delivery tour");
  check(
    "a re-publish appends version 2",
    second.version === 2 && second.steps[0]?.title === "Changed after publish",
    second.steps[0]?.title,
  );

  const servedV2 = await getPublishedFlows(publicKey);
  check(
    "publishing points delivery at the new version",
    servedV2?.[0]?.version === 2,
    servedV2?.[0]?.version,
  );

  console.log("\nActive version and rollback:");

  const v1 = await prisma.flowVersion.findFirstOrThrow({
    where: { flowId: flow.id, version: 1 },
    select: { id: true },
  });
  await prisma.flow.update({
    where: { id: flow.id },
    data: { activeVersionId: v1.id },
  });

  const rolledBack = await getPublishedFlows(publicKey);
  check(
    "repointing the active version rolls delivery back to v1",
    rolledBack?.[0]?.version === 1 &&
      rolledBack?.[0]?.steps[0]?.title === "Create a project",
    rolledBack?.[0]?.version,
  );

  const v2 = await prisma.flowVersion.findFirstOrThrow({
    where: { flowId: flow.id, version: 2 },
    select: { id: true },
  });
  await prisma.flow.update({
    where: { id: flow.id },
    data: { activeVersionId: v2.id },
  });

  const rolledForward = await getPublishedFlows(publicKey);
  check(
    "rolling forward is the same pointer change",
    rolledForward?.[0]?.version === 2,
    rolledForward?.[0]?.version,
  );

  console.log("\nEvent ingestion:");

  const analyticsRunId = `run-${run}-analytics`;
  const anonymousId = `visitor-${run}-analytics`;
  const base = Date.now() - 60_000;
  const at = (seconds: number) =>
    new Date(base + seconds * 1000).toISOString();
  const stepA = second.steps[0]!;
  const stepB = second.steps[1]!;
  const event = (
    name: RuntimeAnalyticsEvent["name"],
    seconds: number,
    stepId?: string,
  ): RuntimeAnalyticsEvent => ({
    eventKey: `${analyticsRunId}:${name}:${stepId ?? ""}`,
    name,
    runId: analyticsRunId,
    flowId: flow.id,
    flowVersion: 2,
    stepId,
    anonymousId,
    route: "/",
    occurredAt: at(seconds),
  });

  const batch = [
    event("flow_started", 0),
    event("step_viewed", 1, stepA.id),
    event("step_completed", 2, stepA.id),
    event("step_viewed", 3, stepB.id),
    event("step_skipped", 4, stepB.id),
    event("flow_completed", 5),
  ];

  const ingested = await ingestRuntimeEvents({
    environment: environment!,
    events: batch,
  });
  check(
    "a fresh batch is accepted once",
    ingested.ok &&
      ingested.result.accepted === batch.length &&
      ingested.result.duplicates === 0 &&
      ingested.result.rejected === 0,
    ingested,
  );

  const replayed = await ingestRuntimeEvents({
    environment: environment!,
    events: batch,
  });
  check(
    "replaying the same batch is deduplicated, not double counted",
    replayed.ok &&
      replayed.result.accepted === 0 &&
      replayed.result.duplicates === batch.length,
    replayed,
  );

  const storedRun = await prisma.flowRun.findUnique({
    where: { id: analyticsRunId },
    select: {
      status: true,
      currentStepId: true,
      flowVersion: true,
      completedAt: true,
      anonymousId: true,
    },
  });
  check(
    "the run mirrors the last status and step without a second row",
    storedRun?.status === "completed" &&
      storedRun?.currentStepId === stepB.id &&
      storedRun?.flowVersion === 2 &&
      storedRun?.completedAt !== null &&
      storedRun?.anonymousId === anonymousId,
    storedRun,
  );
  check(
    "the visitor is recorded anonymously",
    (await prisma.endUser.count({
      where: { environmentId: environment!.id, anonymousId },
    })) === 1,
  );

  const badVersion = await ingestRuntimeEvents({
    environment: environment!,
    events: [
      {
        ...event("step_viewed", 6, stepA.id),
        eventKey: `${analyticsRunId}:bad-version`,
        flowVersion: 99,
      },
    ],
  });
  check(
    "events for a snapshot the environment never published are rejected",
    badVersion.ok && badVersion.result.accepted === 0 &&
      badVersion.result.rejected === 1,
    badVersion,
  );

  console.log("\nFunnel:");

  const funnel = await getFlowAnalyticsForProject(
    owner.user.id,
    owner.project.id,
    environment!.id,
  );
  const liveFunnel = funnel.find((item) => item.flowId === flow.id);
  const funnelStepA = liveFunnel?.steps.find((step) => step.stepId === stepA.id);
  const funnelStepB = liveFunnel?.steps.find((step) => step.stepId === stepB.id);
  check(
    "the funnel counts one started and one completed run",
    liveFunnel?.runsStarted === 1 && liveFunnel?.runsCompleted === 1,
    liveFunnel,
  );
  check(
    "per-step views, completions and skips come from the event stream",
    funnelStepA?.viewed === 1 &&
      funnelStepA?.completed === 1 &&
      funnelStepB?.viewed === 1 &&
      funnelStepB?.skipped === 1,
    { funnelStepA, funnelStepB },
  );
  check(
    "a replayed batch does not inflate the funnel",
    liveFunnel?.runsStarted === 1 && funnelStepA?.viewed === 1,
  );

  const pausedRunId = `run-${run}-paused`;
  const pausedBatch = await ingestRuntimeEvents({
    environment: environment!,
    events: [
      {
        eventKey: `${pausedRunId}:flow_started`,
        name: "flow_started",
        runId: pausedRunId,
        flowId: flow.id,
        flowVersion: 2,
        anonymousId: `visitor-${run}-paused`,
        route: "/",
        occurredAt: at(10),
      },
      {
        eventKey: `${pausedRunId}:flow_paused`,
        name: "flow_paused",
        runId: pausedRunId,
        flowId: flow.id,
        flowVersion: 2,
        anonymousId: `visitor-${run}-paused`,
        route: "/",
        occurredAt: at(11),
      },
    ],
  });
  const pausedFunnel = await getFlowAnalyticsForProject(
    owner.user.id,
    owner.project.id,
    environment!.id,
  ).then((items) => items.find((item) => item.flowId === flow.id));
  check(
    "a paused run still counts as started",
    pausedBatch.ok &&
      pausedBatch.result.accepted === 2 &&
      pausedFunnel?.runsStarted === 2 &&
      pausedFunnel?.runsCompleted === 1,
    { pausedBatch, runsStarted: pausedFunnel?.runsStarted },
  );

  await prisma.flow.update({
    where: { id: flow.id },
    data: { activeVersionId: v1.id },
  });

  const rolledFunnel = await getFlowAnalyticsForProject(
    owner.user.id,
    owner.project.id,
    environment!.id,
  );
  const rolledLive = rolledFunnel.find((item) => item.flowId === flow.id);
  check(
    "the funnel follows the active version, so rollback shows that snapshot",
    rolledLive?.version === 1 && rolledLive?.runsStarted === 0,
    rolledLive,
  );

  await prisma.flow.update({
    where: { id: flow.id },
    data: { activeVersionId: v2.id },
  });

  console.log("\nExclusions:");

  const draftFlow = await prisma.flow.create({
    data: {
      projectId: owner.project.id,
      name: "Never published",
      steps: { create: [steps[0]!] },
    },
    select: { id: true },
  });
  await publish(draftFlow.id, 1, "Never published", { activate: false });

  const servedWithDraft = await getPublishedFlows(publicKey);
  check(
    "a draft flow with a stored version is not delivered",
    servedWithDraft?.length === 1 &&
      servedWithDraft.every((item) => item.flowId !== draftFlow.id),
    servedWithDraft?.map((item) => item.flowId),
  );

  const draftEvent = await ingestRuntimeEvents({
    environment: environment!,
    events: [
      {
        eventKey: `${analyticsRunId}:draft`,
        name: "step_viewed",
        runId: analyticsRunId,
        flowId: draftFlow.id,
        flowVersion: 1,
        stepId: first.steps[0]!.id,
        anonymousId: `visitor-${run}-draft`,
        route: "/",
        occurredAt: at(6),
      },
    ],
  });
  check(
    "events for a draft flow are rejected even if a version row exists",
    draftEvent.ok &&
      draftEvent.result.accepted === 0 &&
      draftEvent.result.rejected === 1,
    draftEvent,
  );

  const brokenFlow = await prisma.flow.create({
    data: {
      projectId: owner.project.id,
      name: "Broken snapshot",
      status: "PUBLISHED",
      steps: { create: [steps[0]!] },
    },
    select: { id: true },
  });
  await prisma.flowVersion.create({
    data: { flowId: brokenFlow.id, version: 1, definition: { nope: true } },
  });

  const servedWithBroken = await getPublishedFlows(publicKey);
  check(
    "a malformed snapshot is skipped instead of failing the response",
    servedWithBroken?.length === 1,
    servedWithBroken?.length,
  );

  console.log("\nRun-state guarantees:");

  const now = new Date().toISOString();
  const state = flowRunStateSchema.parse({
    runId: `run-${run}`,
    flowId: flow.id,
    flowVersion: 2,
    userId: `visitor-${run}`,
    origin: allowedOrigin,
    stepId: "step-1",
    completedStepIds: [],
    status: "active",
    startedAt: now,
    updatedAt: now,
    lastRoute: "/",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  });

  const paused = pauseRun(state, "browser_history");
  check(
    "a history pause keeps the step and any completed steps",
    paused.status === "paused" &&
      paused.pausedReason === "browser_history" &&
      paused.stepId === "step-1" &&
      canStartFlow(paused) === true,
  );

  const completed = completeRun(resumeRun(paused, "/"));
  check(
    "completing records `completedAt` and blocks every restart",
    completed.status === "completed" &&
      completed.completedAt !== undefined &&
      canStartFlow(completed) === false,
  );
  check(
    "a completed run cannot be paused or resumed again",
    pauseRun(completed, "browser_history") === completed &&
      resumeRun(completed, "/") === completed,
  );

  check(
    "a two-route flow matches each step's own route",
    matchRoute("/", { pattern: "/", match: "exact" }) &&
      matchRoute("/projects/new", { pattern: "/projects/new", match: "exact" }) &&
      !matchRoute("/settings/integrations", { pattern: "/projects/new", match: "exact" }),
  );

  console.log("\nDelivery gate:");

  // The gate reads the subscription mirror, and it deliberately allows delivery
  // when Dodo is not configured at all. Dummy keys make this section independent
  // of whether the developer's .env has real ones.
  const savedBilling = {
    key: process.env.DODO_PAYMENTS_API_KEY,
    productId: process.env.DODO_PAYMENTS_PRODUCT_ID,
  };
  process.env.DODO_PAYMENTS_API_KEY = "verify-dummy-key";
  process.env.DODO_PAYMENTS_PRODUCT_ID = "verify-dummy-product";

  const setPlan = async (
    status: "ACTIVE" | "PAST_DUE" | "ON_HOLD" | "CANCELLED",
  ) => {
    await prisma.subscription.upsert({
      where: { organizationId: owner.organization.id },
      create: {
        organizationId: owner.organization.id,
        dodoSubscriptionId: `sub_verify_${run}`,
        dodoProductId: "verify-dummy-product",
        status,
        priceCents: 2900,
        currency: "USD",
        trialEndsAt: new Date(Date.now() + pricing.trialDays * 24 * 60 * 60 * 1000),
      },
      update: { status },
    });
    forgetDeliveryEntitlement(owner.organization.id);
  };

  const noPlan = await getDeliveryState(owner.organization.id);
  check(
    "with a plan required, a workspace without a subscription serves no tours",
    noPlan.paused && noPlan.reason === "billing",
    noPlan,
  );

  await prisma.organization.update({
    where: { id: owner.organization.id },
    data: {
      trialEndsAt: new Date(Date.now() + pricing.trialDays * 24 * 60 * 60 * 1000),
    },
  });
  forgetDeliveryEntitlement(owner.organization.id);
  const cardlessTrial = await getDeliveryState(owner.organization.id);
  check(
    "a new workspace's automatic cardless trial serves tours",
    !cardlessTrial.paused,
    cardlessTrial,
  );

  await prisma.organization.update({
    where: { id: owner.organization.id },
    data: { trialEndsAt: new Date(Date.now() - 1000) },
  });
  forgetDeliveryEntitlement(owner.organization.id);
  const endedTrial = await getDeliveryState(owner.organization.id);
  check(
    "an expired trial without a subscription stops delivery",
    endedTrial.paused && endedTrial.reason === "billing",
    endedTrial,
  );

  await setPlan("ACTIVE");
  const onTrial = await getDeliveryState(owner.organization.id);
  check(
    "an active subscription (a running trial) serves tours",
    !onTrial.paused,
    onTrial,
  );

  await setPlan("PAST_DUE");
  const dunning = await getDeliveryState(owner.organization.id);
  check(
    "a past-due subscription keeps serving while Dodo retries the charge",
    !dunning.paused,
    dunning,
  );

  await setPlan("ON_HOLD");
  const onHold = await getDeliveryState(owner.organization.id);
  check(
    "a trial that ended without a card stops delivery",
    onHold.paused && onHold.reason === "billing",
    onHold,
  );

  await setPlan("CANCELLED");
  const cancelled = await getDeliveryState(owner.organization.id);
  check(
    "a cancelled subscription stops delivery",
    cancelled.paused && cancelled.reason === "billing",
    cancelled,
  );

  delete process.env.DODO_PAYMENTS_API_KEY;
  delete process.env.DODO_PAYMENTS_PRODUCT_ID;
  forgetDeliveryEntitlement(owner.organization.id);
  const unconfigured = await getDeliveryState(owner.organization.id);
  check(
    "with no Dodo configuration, delivery is not blocked (there is no way to buy)",
    !unconfigured.paused,
    unconfigured,
  );

  if (savedBilling.key === undefined) {
    delete process.env.DODO_PAYMENTS_API_KEY;
  } else {
    process.env.DODO_PAYMENTS_API_KEY = savedBilling.key;
  }

  if (savedBilling.productId === undefined) {
    delete process.env.DODO_PAYMENTS_PRODUCT_ID;
  } else {
    process.env.DODO_PAYMENTS_PRODUCT_ID = savedBilling.productId;
  }

  // The HTTP section below asks the running dev server, which applies the same
  // gate, so the workspace needs a plan it will accept.
  await setPlan("ACTIVE");

  console.log("\nHTTP contract:");

  await checkHttp(publicKey, flow.id, 2);

  console.log("\nCleaning up…");
  await prisma.organization.deleteMany({ where: { id: owner.organization.id } });
  await prisma.user.deleteMany({ where: { id: owner.user.id } });

  await prisma.$disconnect();

  if (failures.length > 0) {
    console.error(`\n${failures.length} delivery check(s) failed.`);
    process.exit(1);
  }

  console.log("\nAll delivery checks passed.");
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
