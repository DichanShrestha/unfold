import "server-only";

import { getDb } from "@/lib/db";

/**
 * Tenant-scoped queries. Every function requires a `userId` and derives access
 * from the membership table, so an id guessed from another organization
 * returns `null` rather than data.
 *
 * This module is intentionally free of Next.js request APIs: it can be
 * exercised directly from the isolation check script.
 */

export type Workspace = {
  organization: {
    id: string;
    name: string;
    slug: string;
  };
  role: "OWNER" | "ADMIN" | "MEMBER";
};

export async function getWorkspaceForUser(
  userId: string,
): Promise<Workspace | null> {
  const membership = await getDb().membership.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      organization: { select: { id: true, name: true, slug: true } },
    },
  });

  if (!membership) {
    return null;
  }

  return { organization: membership.organization, role: membership.role };
}

export type ProjectSummary = {
  id: string;
  name: string;
  slug: string;
  environmentCount: number;
  flowCount: number;
  liveFlowCount: number;
  createdAt: Date;
};

export async function listProjectsForUser(
  userId: string,
): Promise<ProjectSummary[]> {
  const projects = await getDb().project.findMany({
    where: {
      organization: {
        memberships: { some: { userId } },
      },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      slug: true,
      createdAt: true,
      _count: { select: { environments: true } },
      flows: {
        select: { activeVersionId: true },
      },
    },
  });

  return projects.map(({ _count, flows, ...project }) => ({
    ...project,
    environmentCount: _count.environments,
    flowCount: flows.length,
    liveFlowCount: flows.filter((flow) => flow.activeVersionId !== null).length,
  }));
}

export type ProjectDetail = {
  id: string;
  name: string;
  slug: string;
  organization: { id: string; name: string; slug: string };
  environments: Array<{
    id: string;
    kind: "DEVELOPMENT" | "STAGING" | "PRODUCTION";
    publicKey: string;
    allowedOrigins: string[];
  }>;
};

export async function getProjectForUser(
  userId: string,
  projectId: string,
): Promise<ProjectDetail | null> {
  return getDb().project.findFirst({
    where: {
      id: projectId,
      organization: {
        memberships: { some: { userId } },
      },
    },
    select: {
      id: true,
      name: true,
      slug: true,
      organization: { select: { id: true, name: true, slug: true } },
      environments: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          kind: true,
          publicKey: true,
          allowedOrigins: true,
        },
      },
    },
  });
}

export type DraftStepSummary = {
  id: string;
  position: number;
  type: string;
  title: string | null;
  body: string | null;
  placement: string;
  completionType: string;
  completionEvent: string | null;
  completionRoute: string | null;
  routePattern: string;
  routeMatch: string;
  targetSelector: string | null;
  targetMetadata: unknown;
  presentation: unknown;
  updatedAt: Date;
};

export type FlowVersionSummary = {
  version: number;
  publishedAt: Date;
};

export type DraftFlowSummary = {
  id: string;
  name: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  activeVersion: FlowVersionSummary | null;
  /** Newest 20 snapshots; older history is not shown yet. */
  versions: FlowVersionSummary[];
  steps: DraftStepSummary[];
};

/**
 * Draft flows are builder data, so they are only readable by a member of the
 * project's organization. Published snapshots are a separate table.
 */
export async function listDraftFlowsForProject(
  userId: string,
  projectId: string,
): Promise<DraftFlowSummary[]> {
  const flows = await getDb().flow.findMany({
    where: {
      projectId,
      project: { organization: { memberships: { some: { userId } } } },
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      status: true,
      activeVersion: { select: { version: true, publishedAt: true } },
      versions: {
        orderBy: { version: "desc" },
        take: 20,
        select: { version: true, publishedAt: true },
      },
      steps: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          position: true,
          type: true,
          title: true,
          body: true,
          placement: true,
          completionType: true,
          completionEvent: true,
          completionRoute: true,
          routePattern: true,
          routeMatch: true,
          targetSelector: true,
          targetMetadata: true,
          presentation: true,
          updatedAt: true,
        },
      },
    },
  });

  return flows;
}
