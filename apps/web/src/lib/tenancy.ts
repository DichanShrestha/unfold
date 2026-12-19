import "server-only";

import { suggestedStepTitle } from "@onboarding/schemas";
import { getDb } from "@/lib/db";
import { readTargetElement } from "@/lib/step-target";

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
  label: string | null;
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
  description: string | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  activeVersion: FlowVersionSummary | null;
  /** Newest 20 snapshots; older history is not shown yet. */
  versions: FlowVersionSummary[];
  steps: DraftStepSummary[];
  /** Draft differs from the live snapshot, so publishing is needed to update visitors. */
  hasDraftChanges: boolean;
};

type PublishedSnapshotStep = {
  id?: string;
  title?: string;
  body?: string;
  placement?: string;
  presentation?: unknown;
  target?: { route?: { pattern?: string; match?: string }; selector?: string };
  completion?: { type?: string; eventName?: string; route?: string };
};

function normalizedPresentation(value: unknown) {
  const source =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};

  return {
    backdrop:
      source.backdrop === "none" ||
      source.backdrop === "strong" ||
      source.backdrop === "soft"
        ? source.backdrop
        : "soft",
    showArrow: source.showArrow !== false,
    showProgress: source.showProgress !== false,
    dismissible: source.dismissible !== false,
    primaryActionLabel:
      typeof source.primaryActionLabel === "string" &&
      source.primaryActionLabel.length > 0
        ? source.primaryActionLabel
        : undefined,
    secondaryActionLabel:
      typeof source.secondaryActionLabel === "string" &&
      source.secondaryActionLabel.length > 0
        ? source.secondaryActionLabel
        : undefined,
  };
}

function publishedDraftSignature(flow: {
  name: string;
  description: string | null;
  steps: DraftStepSummary[];
}) {
  return JSON.stringify({
    name: flow.name,
    description: flow.description ?? null,
    steps: flow.steps.map((step, index) => {
      const completionType =
        step.completionType === "event" ||
        step.completionType === "route_reached" ||
        step.completionType === "target_click"
          ? step.completionType
          : "button";

      return {
        id: step.id,
        title:
          step.title?.trim() ||
          suggestedStepTitle(readTargetElement(step.targetMetadata) ?? undefined) ||
          `Step ${index + 1}`,
        body: step.body ?? undefined,
        placement: step.placement,
        route: step.routePattern,
        match: step.routeMatch,
        selector: step.targetSelector ?? undefined,
        completionType,
        eventName:
          completionType === "event"
            ? (step.completionEvent ?? undefined)
            : undefined,
        completionRoute:
          completionType === "route_reached"
            ? (step.completionRoute ?? undefined)
            : undefined,
        presentation: normalizedPresentation(step.presentation),
      };
    }),
  });
}

function liveSnapshotSignature(definition: unknown, flowName: string) {
  const snapshot =
    definition && typeof definition === "object"
      ? (definition as { name?: string; description?: string; steps?: PublishedSnapshotStep[] })
      : {};
  const steps = Array.isArray(snapshot.steps) ? snapshot.steps : [];

  return JSON.stringify({
    name: snapshot.name ?? flowName,
    description: snapshot.description ?? null,
    steps: steps.map((step) => ({
      id: step.id,
      title: step.title,
      body: step.body,
      placement: step.placement,
      route: step.target?.route?.pattern,
      match: step.target?.route?.match,
      selector: step.target?.selector,
      completionType: step.completion?.type ?? "button",
      eventName:
        step.completion?.type === "event"
          ? step.completion.eventName
          : undefined,
      completionRoute:
        step.completion?.type === "route_reached"
          ? step.completion.route
          : undefined,
      presentation: normalizedPresentation(step.presentation),
    })),
  });
}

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
      description: true,
      status: true,
      activeVersion: {
        select: { version: true, publishedAt: true, definition: true },
      },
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
          label: true,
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

  return flows.map(({ activeVersion, ...flow }) => {
    const live = activeVersion
      ? { version: activeVersion.version, publishedAt: activeVersion.publishedAt }
      : null;
    const hasDraftChanges =
      activeVersion !== null &&
      publishedDraftSignature(flow) !==
        liveSnapshotSignature(activeVersion.definition, flow.name);

    return { ...flow, activeVersion: live, hasDraftChanges };
  });
}
