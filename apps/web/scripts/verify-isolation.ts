/**
 * Milestone 1 isolation check.
 *
 * Creates two independent accounts, organizations and projects against the real
 * database, then exercises the same tenant-scoped queries the dashboard uses.
 * It proves that a user cannot read another organization's project by id.
 *
 * Run with: npm run verify:isolation
 */
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  getProjectForUser,
  getWorkspaceForUser,
  listProjectsForUser,
} from "../src/lib/tenancy";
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

function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) {
    console.log(`  ok  ${label}`);
    return;
  }

  console.error(`  FAIL ${label}`, detail ?? "");
  failures.push(label);
}

async function seedAccount(input: {
  email: string;
  name: string;
  projectName: string;
}) {
  const user = await prisma.user.create({
    data: { id: `verify_${run}_${input.email}`, email: input.email },
  });

  const organization = await prisma.organization.create({
    data: {
      name: input.name,
      slug: `${slugify(input.name)}-${run}`,
      memberships: {
        create: { userId: user.id, role: "OWNER" },
      },
    },
  });

  const project = await prisma.project.create({
    data: {
      name: input.projectName,
      slug: `${slugify(input.projectName)}-${run}`,
      organizationId: organization.id,
      environments: {
        create: [
          { kind: "DEVELOPMENT" },
          { kind: "STAGING" },
          { kind: "PRODUCTION" },
        ],
      },
    },
    include: { environments: true },
  });

  return { user, organization, project };
}

async function main() {
  if (slugify("Acme Studio!") !== "acme-studio") {
    failures.push("slugify");
    console.error("  FAIL slugify");
  }

  console.log("\nSeeding two isolated accounts…");

  const alpha = await seedAccount({
    email: `alpha-${run}@verify.local`,
    name: "Alpha Workspace",
    projectName: "Alpha Site",
  });

  const beta = await seedAccount({
    email: `beta-${run}@verify.local`,
    name: "Beta Workspace",
    projectName: "Beta Site",
  });

  const alphaWorkspace = await getWorkspaceForUser(alpha.user.id);
  const betaWorkspace = await getWorkspaceForUser(beta.user.id);

  console.log("\nIsolation assertions:");

  check(
    "each user resolves their own workspace",
    alphaWorkspace?.organization.id === alpha.organization.id &&
      betaWorkspace?.organization.id === beta.organization.id,
  );

  check(
    "three environments are created per project",
    alpha.project.environments.length === 3 &&
      beta.project.environments.length === 3,
  );

  check(
    "public keys are unique across projects",
    new Set([
      ...alpha.project.environments.map((environment) => environment.publicKey),
      ...beta.project.environments.map((environment) => environment.publicKey),
    ]).size === 6,
  );

  const alphaProjects = await listProjectsForUser(alpha.user.id);
  const betaProjects = await listProjectsForUser(beta.user.id);

  check(
    "project list only returns the caller's projects",
    alphaProjects.length === 1 &&
      alphaProjects[0]?.id === alpha.project.id &&
      betaProjects.length === 1 &&
      betaProjects[0]?.id === beta.project.id,
    { alphaProjects, betaProjects },
  );

  const crossTenant = await getProjectForUser(
    alpha.user.id,
    beta.project.id,
  );
  check(
    "a project id from another organization returns null",
    crossTenant === null,
    crossTenant,
  );

  const ownProject = await getProjectForUser(alpha.user.id, alpha.project.id);
  check(
    "a member can read their own project and environments",
    ownProject?.id === alpha.project.id &&
      ownProject.environments.length === 3,
  );

  console.log("\nCleaning up…");
  await prisma.organization.deleteMany({
    where: { id: { in: [alpha.organization.id, beta.organization.id] } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: [alpha.user.id, beta.user.id] } },
  });

  await prisma.$disconnect();

  if (failures.length > 0) {
    console.error(`\n${failures.length} isolation check(s) failed.`);
    process.exit(1);
  }

  console.log("\nAll isolation checks passed.");
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
