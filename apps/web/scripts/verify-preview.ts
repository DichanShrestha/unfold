/**
 * Milestone 7 draft-preview check.
 *
 * Seeds two accounts against the real database and exercises the preview
 * capability: tenant scope, exact-origin authorization, expiry, reuse, the
 * draft-not-published contract and publish-time validation errors. When the
 * dashboard is running it also checks the HTTP contract (CORS, no-store, 403,
 * 404, 422, 200).
 *
 * Run with: npm run verify:preview
 */
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { buildPublishedDefinition } from "../src/lib/publish";
import { createPreviewSession, getPreviewLookup } from "../src/lib/preview";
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
const demoOrigin = new URL(
  process.env.NEXT_PUBLIC_DEMO_URL ?? "http://localhost:3001",
).origin;
const baseUrl = process.env.VERIFY_BASE_URL ?? "http://localhost:3000";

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
    data: { id: `verify_preview_${run}_${label}`, email: `${label}-${run}@verify.local` },
  });

  const organization = await prisma.organization.create({
    data: {
      name: `Preview ${label}`,
      slug: `${slugify(`preview-${label}`)}-${run}`,
      memberships: { create: { userId: user.id, role: "OWNER" } },
    },
  });

  const project = await prisma.project.create({
    data: {
      name: "Preview Target",
      slug: `preview-target-${label}-${run}`,
      organizationId: organization.id,
      environments: {
        create: [
          { kind: "DEVELOPMENT", allowedOrigins: [demoOrigin] },
          { kind: "STAGING", allowedOrigins: [demoOrigin] },
          { kind: "PRODUCTION", allowedOrigins: [demoOrigin] },
        ],
      },
    },
  });

  return { user, organization, project };
}

async function httpPreview(token: string, origin: string | null) {
  const headers: Record<string, string> = {};
  if (origin) headers.origin = origin;

  const response = await fetch(
    `${baseUrl}/api/sdk/preview?token=${encodeURIComponent(token)}`,
    { headers, cache: "no-store" },
  );

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  return {
    status: response.status,
    allowOrigin: response.headers.get("access-control-allow-origin"),
    cacheControl: response.headers.get("cache-control"),
    vary: response.headers.get("vary"),
    body,
  };
}

async function main() {
  console.log("\nSeeding preview projects…");

  const owner = await seedAccount("owner");
  const stranger = await seedAccount("stranger");

  const flow = await prisma.flow.create({
    data: {
      projectId: owner.project.id,
      name: "Preview tour",
      status: "PUBLISHED",
      steps: {
        create: [
          {
            position: 0,
            type: "spotlight_tooltip",
            title: "Published title",
            routePattern: "/",
            targetSelector: '[data-tour="create-project"]',
            targetMetadata: { health: "stable" },
          },
        ],
      },
      versions: {
        create: [
          {
            version: 1,
            definition: {
              schemaVersion: 1,
              flowId: "placeholder",
              version: 1,
              name: "Preview tour",
              steps: [],
              publishedAt: new Date().toISOString(),
            },
          },
        ],
      },
    },
    select: { id: true },
  });

  // The published snapshot is intentionally stale; the preview must show the
  // *draft* title and the next version number, not the stored v1.
  await prisma.flow.update({
    where: { id: flow.id },
    data: { activeVersionId: (await prisma.flowVersion.findFirstOrThrow({ where: { flowId: flow.id } })).id },
  });

  await prisma.flowStep.updateMany({
    where: { flowId: flow.id },
    data: { title: "Draft title" },
  });

  console.log("\nCapabilities:");

  const created = await createPreviewSession({
    userId: owner.user.id,
    projectId: owner.project.id,
    flowId: flow.id,
    dashboardOrigin: "http://localhost:3000",
  });

  check(
    "a member gets a demo URL with the token in the fragment",
    created !== null &&
      created.demoUrl.startsWith(`${demoOrigin}/#onboarding_preview=`) &&
      created.demoUrl.includes(created.sessionId),
    created,
  );

  const foreign = await createPreviewSession({
    userId: stranger.user.id,
    projectId: owner.project.id,
    flowId: flow.id,
    dashboardOrigin: "http://localhost:3000",
  });
  check("a non-member cannot create a preview session", foreign === null);

  const token = created?.sessionId ?? "";

  const lookup = await getPreviewLookup(token, demoOrigin);
  check(
    "the recorded origin resolves the draft and its next version",
    lookup.ok && lookup.build.ok && lookup.build.definition.version === 2,
    lookup.ok && lookup.build.ok ? lookup.build.definition : lookup,
  );
  check(
    "the preview shows the draft copy, not the published snapshot",
    lookup.ok &&
      lookup.build.ok &&
      lookup.build.definition.steps[0]?.title === "Draft title",
    lookup.ok && lookup.build.ok ? lookup.build.definition.steps[0]?.title : lookup,
  );

  const repeated = await getPreviewLookup(token, demoOrigin);
  check("a preview session is reusable for its lifetime", repeated.ok);

  const wrongOrigin = await getPreviewLookup(token, "http://evil.example");
  check(
    "another origin is refused with 403",
    !wrongOrigin.ok && wrongOrigin.status === 403 && wrongOrigin.reason === "origin",
    wrongOrigin,
  );

  const noOrigin = await getPreviewLookup(token, null);
  check(
    "a request without an Origin is refused",
    !noOrigin.ok && noOrigin.status === 403,
    noOrigin,
  );

  const unknown = await getPreviewLookup("unknown-preview-token", demoOrigin);
  check(
    "an unknown token is 404",
    !unknown.ok && unknown.status === 404 && unknown.reason === "missing",
    unknown,
  );

  console.log("\nExpiry and validation:");

  const expired = await prisma.previewSession.update({
    where: { id: token },
    data: { expiresAt: new Date(Date.now() - 60_000) },
    select: { id: true },
  });
  const expiredLookup = await getPreviewLookup(expired.id, demoOrigin);
  check(
    "an expired token is 404",
    !expiredLookup.ok && expiredLookup.status === 404 && expiredLookup.reason === "expired",
    expiredLookup,
  );

  const fresh = await createPreviewSession({
    userId: owner.user.id,
    projectId: owner.project.id,
    flowId: flow.id,
    dashboardOrigin: "http://localhost:3000",
  });
  const freshToken = fresh?.sessionId ?? "";

  await prisma.flowStep.create({
    data: {
      flowId: flow.id,
      position: 1,
      type: "spotlight_tooltip",
      title: "Broken draft step",
      routePattern: "/",
      targetSelector: null,
    },
  });

  const broken = await getPreviewLookup(freshToken, demoOrigin);
  check(
    "a draft that would not publish reports the publish error instead of serving it",
    broken.ok && !broken.build.ok,
    broken.ok ? broken.build : broken,
  );

  await prisma.flow.update({ where: { id: flow.id }, data: { status: "DRAFT" } });
  const brokenStep = await prisma.flowStep.findFirstOrThrow({
    where: { flowId: flow.id, position: 1 },
    select: { id: true },
  });
  await prisma.flowStep.delete({ where: { id: brokenStep.id } });
  const draftAgain = await getPreviewLookup(freshToken, demoOrigin);
  check(
    "preview does not require the flow to be published",
    draftAgain.ok && draftAgain.build.ok,
    draftAgain,
  );

  // Sanity: the same builder function that the preview uses rejects the same
  // broken draft at publish time.
  const rejected = buildPublishedDefinition({
    flowId: flow.id,
    name: "Preview tour",
    activationEvent: null,
    version: 9,
    publishedAt: new Date(),
    steps: [
      {
        id: "x",
        position: 0,
        type: "spotlight_tooltip",
        title: null,
        body: null,
        placement: "auto",
        routePattern: "/",
        routeMatch: "exact",
        targetSelector: null,
        targetMetadata: {},
        navigationMode: "none",
        navigationUrl: null,
        completionType: "button",
        completionEvent: null,
        completionRoute: null,
        presentation: null,
      },
    ],
  });
  check("publishing still rejects the same invalid step", !rejected.ok, rejected);

  console.log("\nHTTP contract:");

  let dashboardUp = true;
  try {
    const response = await fetch(baseUrl, { cache: "no-store" });
    dashboardUp = response.status < 500;
  } catch {
    dashboardUp = false;
  }

  if (!dashboardUp) {
    console.log("  --  dashboard not running; skipping HTTP checks");
  } else {
    const ok = await httpPreview(freshToken, demoOrigin);
    check(
      "an allowed origin gets 200 with a CORS grant",
      ok.status === 200 && ok.allowOrigin === demoOrigin,
      ok,
    );
    check(
      "the response is a preview document and not cacheable",
      (ok.body as { mode?: string } | null)?.mode === "preview" &&
        ok.cacheControl === "no-store" &&
        (ok.vary ?? "").includes("Origin"),
      { body: ok.body, cacheControl: ok.cacheControl, vary: ok.vary },
    );

    const wrong = await httpPreview(freshToken, "http://evil.example");
    check(
      "another origin gets 403 without CORS",
      wrong.status === 403 && wrong.allowOrigin === null,
      wrong,
    );

    const missing = await httpPreview("unknown-preview-token", demoOrigin);
    check(
      "an unknown token gets 404 without CORS",
      missing.status === 404 && missing.allowOrigin === null,
      missing,
    );

    await prisma.flowStep.create({
      data: {
        flowId: flow.id,
        position: 1,
        type: "spotlight_tooltip",
        title: "Broken draft step",
        routePattern: "/",
        targetSelector: null,
      },
    });
    const invalid = await httpPreview(freshToken, demoOrigin);
    check(
      "an invalid draft gets 422 with the publish error",
      invalid.status === 422 &&
        typeof (invalid.body as { error?: unknown } | null)?.error === "string",
      invalid,
    );
    await prisma.flowStep.deleteMany({
      where: { flowId: flow.id, position: 1 },
    });
  }

  console.log("\nCleaning up…");
  await prisma.organization.deleteMany({
    where: { id: { in: [owner.organization.id, stranger.organization.id] } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: [owner.user.id, stranger.user.id] } },
  });

  await prisma.$disconnect();

  if (failures.length > 0) {
    console.error(`\n${failures.length} preview check(s) failed.`);
    process.exit(1);
  }

  console.log("\nAll preview checks passed.");
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
