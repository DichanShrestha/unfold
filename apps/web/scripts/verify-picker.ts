/**
 * Milestone 2 picker-session check.
 *
 * Seeds one account and project against the real database, then exercises the
 * same helpers the dashboard and picker API use: capability creation, scope,
 * expiry, revocation, cross-tenant refusal, and selector fallback resolution.
 *
 * It does not touch the browser or the overlay; the overlay is verified in a
 * real tab (see docs/testing.md).
 *
 * Run with: npm run verify:picker
 */
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { rankCandidates, resolveTarget } from "@onboarding/runtime";
import type { SelectorCandidate } from "@onboarding/schemas";
import { PrismaClient } from "../src/generated/prisma/client";
import { createPickerSession, getActivePickerSession } from "../src/lib/picker";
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
const demoOrigin = new URL("http://localhost:3001").origin;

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
    data: { id: `verify_picker_${run}_${email}`, email },
  });

  const organization = await prisma.organization.create({
    data: {
      name: `Picker ${email}`,
      slug: `${slugify(`picker-${email}`)}-${run}`,
      memberships: { create: { userId: user.id, role: "OWNER" } },
    },
  });

  const project = await prisma.project.create({
    data: {
      name: "Picker Target",
      slug: `picker-target-${run}`,
      organizationId: organization.id,
      environments: {
        create: [
          { kind: "DEVELOPMENT", allowedOrigins: [demoOrigin] },
          { kind: "STAGING" },
          { kind: "PRODUCTION" },
        ],
      },
    },
    include: { environments: true },
  });

  return { user, organization, project };
}

function candidate(
  selector: string,
  strategy: SelectorCandidate["strategy"],
  score: number,
): SelectorCandidate {
  return { selector, strategy, score, unique: true, matchCount: 1 };
}

async function main() {
  console.log("\nSeeding a picker project…");

  const owner = await seedAccount(`owner-${run}@verify.local`);
  const outsider = await seedAccount(`outsider-${run}@verify.local`);
  const dashboardOrigin = "http://localhost:3000";

  console.log("\nSession creation:");

  const created = await createPickerSession({
    userId: owner.user.id,
    projectId: owner.project.id,
    dashboardOrigin,
  });

  check("a session is created for a member", created !== null);

  if (!created) {
    throw new Error("cannot continue without a session");
  }

  const demoUrl = new URL(created.demoUrl);
  const handoff = new URLSearchParams(demoUrl.hash.replace(/^#/, ""));
  check(
    "the demo URL carries the session and dashboard origin in the fragment",
    handoff.get("onboarding_picker") === created.sessionId &&
      handoff.get("dashboard_origin") === dashboardOrigin &&
      demoUrl.search === "",
    created.demoUrl,
  );

  const active = await getActivePickerSession(created.sessionId);
  check(
    "the session resolves to the project, development environment and draft flow",
    active?.projectId === owner.project.id &&
      active.environmentKind === "DEVELOPMENT" &&
      active.flowName === "First tour",
    active,
  );

  const again = await createPickerSession({
    userId: owner.user.id,
    projectId: owner.project.id,
    dashboardOrigin,
  });
  check(
    "a second session reuses the same draft flow instead of duplicating it",
    again !== null && again.flowName === "First tour",
    again,
  );

  const secondFlow = await prisma.flow.create({
    data: { projectId: owner.project.id, name: "Second tour" },
    select: { id: true, name: true },
  });
  const targeted = await createPickerSession({
    userId: owner.user.id,
    projectId: owner.project.id,
    flowId: secondFlow.id,
    dashboardOrigin,
  });
  const targetedActive = targeted
    ? await getActivePickerSession(targeted.sessionId)
    : null;
  check(
    "a session can target a specific tour instead of the first one",
    targeted?.flowName === secondFlow.name &&
      targetedActive?.flowId === secondFlow.id,
    { targeted, targetedActive },
  );

  check(
    "an unknown flow id does not mint a session",
    (await createPickerSession({
      userId: owner.user.id,
      projectId: owner.project.id,
      flowId: `missing-${run}`,
      dashboardOrigin,
    })) === null,
  );

  console.log("\nScope and authorization:");

  const crossTenant = await createPickerSession({
    userId: outsider.user.id,
    projectId: owner.project.id,
    dashboardOrigin,
  });
  check(
    "a non-member cannot mint a session for the project",
    crossTenant === null,
  );

  check(
    "an unknown session id does not resolve",
    (await getActivePickerSession(`unknown-${run}`)) === null,
  );

  const expired = await prisma.pickerSession.create({
    data: {
      environmentId: owner.project.environments[0]!.id,
      projectId: owner.project.id,
      flowId: (await getActivePickerSession(created.sessionId))!.flowId,
      createdByUserId: owner.user.id,
      origin: "http://localhost:3001",
      dashboardOrigin,
      expiresAt: new Date(Date.now() - 60_000),
    },
    select: { id: true },
  });

  check(
    "an expired session does not resolve",
    (await getActivePickerSession(expired.id)) === null,
  );

  await prisma.pickerSession.update({
    where: { id: created.sessionId },
    data: { consumedAt: new Date() },
  });

  check(
    "a revoked (consumed) session does not resolve",
    (await getActivePickerSession(created.sessionId)) === null,
  );

  console.log("\nSelector fallback:");

  const fallback = candidate("a.legacy-class", "class", 30);
  const primary = candidate('[data-tour="create-project"]', "test_attribute", 88);

  const ranked = rankCandidates([fallback, primary]);
  check(
    "the product attribute outranks the class candidate",
    ranked[0]?.candidate.selector === primary.selector,
    ranked,
  );

  const scope = (present: string[]) => ({
    querySelector(selector: string) {
      if (selector === "a:not-valid[") {
        throw new SyntaxError("invalid selector");
      }
      return present.includes(selector) ? { selector } : null;
    },
  });

  const resolvedPrimary = resolveTarget(scope([primary.selector, fallback.selector]), [
    primary,
    fallback,
  ]);
  check(
    "the primary selector wins when it still matches",
    resolvedPrimary?.candidate.selector === primary.selector &&
      resolvedPrimary.usedFallback === false,
    resolvedPrimary,
  );

  const resolvedFallback = resolveTarget(scope([fallback.selector]), [
    primary,
    fallback,
  ]);
  check(
    "a renamed product attribute falls back to the next candidate",
    resolvedFallback?.candidate.selector === fallback.selector &&
      resolvedFallback.usedFallback === true,
    resolvedFallback,
  );

  const invalid = candidate("a:not-valid[", "class", 30);
  const resolvedInvalid = resolveTarget(scope([fallback.selector]), [
    invalid,
    fallback,
  ]);
  check(
    "an invalid selector is skipped instead of throwing",
    resolvedInvalid?.candidate.selector === fallback.selector &&
      resolvedInvalid.usedFallback === true,
    resolvedInvalid,
  );

  check(
    "nothing resolves when no candidate matches",
    resolveTarget(scope([]), [primary, fallback]) === null,
  );

  console.log("\nCleaning up…");
  await prisma.organization.deleteMany({
    where: { id: { in: [owner.organization.id, outsider.organization.id] } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: [owner.user.id, outsider.user.id] } },
  });

  await prisma.$disconnect();

  if (failures.length > 0) {
    console.error(`\n${failures.length} picker check(s) failed.`);
    process.exit(1);
  }

  console.log("\nAll picker checks passed.");
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
