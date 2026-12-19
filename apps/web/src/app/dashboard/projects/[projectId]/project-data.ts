import "server-only";

import { cache } from "react";
import { notFound } from "next/navigation";
import { getFlowAnalyticsForProject } from "@/lib/analytics";
import {
  getProjectForUser,
  listDraftFlowsForProject,
  type DraftFlowSummary,
  type ProjectDetail,
} from "@/lib/tenancy";
import { requireWorkspace } from "@/lib/workspace";

/**
 * Shared project loaders. React's `cache` dedupes them within one request, so
 * the rail, the page header and the page body resolve the same project with a
 * single query.
 */
export const getProjectBase = cache(async (projectId: string) => {
  const { user, workspace } = await requireWorkspace();
  const project = await getProjectForUser(user.id, projectId);

  if (!project) {
    notFound();
  }

  return { user, workspace, project };
});

export type ProjectEnvironment = ProjectDetail["environments"][number];

export const ENVIRONMENT_META = {
  DEVELOPMENT: {
    label: "Development",
    description: "Local builds, preview URLs and the picker.",
  },
  STAGING: {
    label: "Staging",
    description: "A shared rehearsal against production-like data.",
  },
  PRODUCTION: {
    label: "Production",
    description: "Live traffic from your real visitors.",
  },
} as const;

/** `?env=` is an environment id; anything unknown falls back to Development. */
export function resolveEnvironment(
  project: ProjectDetail,
  requested?: string,
): ProjectEnvironment {
  const environment =
    project.environments.find((item) => item.id === requested) ??
    project.environments[0];

  if (!environment) {
    notFound();
  }

  return environment;
}

export const getProjectFlows = cache(
  async (projectId: string): Promise<DraftFlowSummary[]> => {
    const { user, project } = await getProjectBase(projectId);

    return listDraftFlowsForProject(user.id, project.id);
  },
);

export const getProjectAnalytics = cache(
  async (projectId: string, environmentId: string) => {
    const { user, project } = await getProjectBase(projectId);

    return getFlowAnalyticsForProject(user.id, project.id, environmentId);
  },
);

/** Everything a project surface needs, in one call. */
export async function loadProject(
  projectId: string,
  requestedEnvironment?: string,
) {
  const { user, workspace, project } = await getProjectBase(projectId);
  const environment = resolveEnvironment(project, requestedEnvironment);
  const flows = await getProjectFlows(projectId);

  return { user, workspace, project, environment, flows };
}

/** The four setup gates, in the order a customer meets them. */
export function getSetupChecks(project: ProjectDetail, flows: DraftFlowSummary[]) {
  const stepCount = flows.reduce((total, flow) => total + flow.steps.length, 0);
  const publishedVersions = flows.reduce(
    (total, flow) => total + flow.versions.length,
    0,
  );
  const liveFlows = flows.filter((flow) => flow.activeVersion).length;
  const originConfigured = project.environments.some(
    (item) => item.allowedOrigins.length > 0,
  );

  const checks = [
    {
      key: "origin",
      label: "App address allowed",
      done: originConfigured,
      section: "install",
    },
    {
      key: "steps",
      label: "First step picked",
      done: stepCount > 0,
      section: "tours",
    },
    {
      key: "published",
      label: "Published",
      done: publishedVersions > 0,
      section: "tours",
    },
    {
      key: "live",
      label: "Tour is live",
      done: liveFlows > 0,
      section: "tours",
    },
  ] as const;

  return {
    checks,
    doneCount: checks.filter((check) => check.done).length,
    nextCheck: checks.find((check) => !check.done) ?? null,
    stepCount,
    liveFlows,
    originConfigured,
    publishedVersions,
    hasSteps: stepCount > 0,
  };
}

export function projectPath(projectId: string, section?: string): string {
  const base = `/dashboard/projects/${projectId}`;

  return section ? `${base}/${section}` : base;
}

/** The same snippets the install surface shows, oriented around one key. */
export function runtimeSnippets(apiOrigin: string, projectKey: string) {
  return {
    react: `"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { install } from "@mavcue/sdk";

export function MavcueTour() {
  const router = useRouter();

  useEffect(() => {
    const tour = install({
      apiOrigin: "${apiOrigin}",
      projectKey: "${projectKey}",
      // Published guides appear in the floating Help launcher by default.
      // Use launcher: false to disable it, or { position, label, title } to style it.
      navigate: (path) => router.push(path),
      prefetch: (path) => router.prefetch(path),
    });

    // You can also start a guide yourself: await tour.start(flowId);
    return () => tour.destroy();
  }, [router]);

  return null;
}`,
    vanilla: `import { install } from "@mavcue/sdk";

const tour = install({
  apiOrigin: "${apiOrigin}",
  projectKey: "${projectKey}",
  // Published guides appear in the floating Help launcher by default.
});

// Start a guide from your own UI if you prefer:
// await tour.start(flowId);

// When the app finishes a real action:
window.dispatchEvent(
  new CustomEvent("onboarding:event", {
    detail: { name: "project_created" },
  }),
);`,
    events: `// No handle needed — any part of your app can signal Mavcue.
window.dispatchEvent(
  new CustomEvent("onboarding:event", {
    detail: { name: "project_created" },
  }),
);`,
  };
}
