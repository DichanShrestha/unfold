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
  getDeliveryEnvironment,
  getPublishedFlows,
  isOriginAllowed,
} from "../src/lib/delivery";
import { buildPublishedDefinition } from "../src/lib/publish";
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
    completionType: "button",
    completionEvent: null,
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
    completionType: "button",
    completionEvent: null,
    presentation: undefined,
  },
];

async function publish(flowId: string, version: number, name: string) {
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

  await prisma.flowVersion.create({
    data: { flowId, version, definition: built.definition },
  });

  return built.definition;
}

async function checkHttp(publicKey: string) {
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

  const served = await getPublishedFlows(publicKey);
  check(
    "the delivery API serves exactly the published flow",
    served?.length === 1 && served[0]?.flowId === flow.id,
    served,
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
    "delivery serves the latest version",
    servedV2?.[0]?.version === 2,
    servedV2?.[0]?.version,
  );

  console.log("\nExclusions:");

  const draftFlow = await prisma.flow.create({
    data: {
      projectId: owner.project.id,
      name: "Never published",
      steps: { create: [steps[0]!] },
    },
    select: { id: true },
  });
  await publish(draftFlow.id, 1, "Never published");

  const servedWithDraft = await getPublishedFlows(publicKey);
  check(
    "a draft flow with a stored version is not delivered",
    servedWithDraft?.length === 1 &&
      servedWithDraft.every((item) => item.flowId !== draftFlow.id),
    servedWithDraft?.map((item) => item.flowId),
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

  console.log("\nHTTP contract:");

  await checkHttp(publicKey);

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
