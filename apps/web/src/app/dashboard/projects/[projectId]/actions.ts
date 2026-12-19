"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { createPickerSession, getAppOrigin } from "@/lib/picker";
import { buildPublishedDefinition } from "@/lib/publish";
import { getRequestOrigin } from "@/lib/request-origin";
import { getProjectForUser } from "@/lib/tenancy";

/**
 * Actions land back on the surface that owns the control, with `?env=` intact
 * so the rail keeps showing the environment the change was made in.
 */
function projectSurface(
  projectId: string,
  section: "install" | "tours",
  params: Record<string, string | number | undefined> = {},
): string {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      query.set(key, String(value));
    }
  }

  // A fresh timestamp remounts the toast even when the same message is shown
  // twice in a row (for example, deleting two steps back to back).
  query.set("t", String(Date.now()));

  const suffix = query.size > 0 ? `?${query.toString()}` : "";

  return `/dashboard/projects/${projectId}/${section}${suffix}`;
}

/**
 * Permanently removes a project and everything scoped to it. Only owners and
 * admins may delete; the browser must type the project name to confirm.
 */
export async function deleteProject(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const confirmation = String(formData.get("confirm") ?? "").trim();

  if (!projectId) {
    redirect("/dashboard");
  }

  const project = await getProjectForUser(user.id, projectId);

  if (!project) {
    redirect("/dashboard");
  }

  const db = getDb();
  const membership = await db.membership.findUnique({
    where: {
      userId_organizationId: {
        userId: user.id,
        organizationId: project.organization.id,
      },
    },
    select: { role: true },
  });

  if (
    !membership ||
    (membership.role !== "OWNER" && membership.role !== "ADMIN")
  ) {
    redirect(`/dashboard/projects/${project.id}?delete=forbidden&t=${Date.now()}`);
  }

  if (confirmation.toLowerCase() !== project.name.trim().toLowerCase()) {
    redirect(`/dashboard/projects/${project.id}?delete=mismatch&t=${Date.now()}`);
  }

  let deleted = false;

  try {
    await db.project.delete({ where: { id: project.id } });
    deleted = true;
  } catch (error) {
    console.error("[projects] delete failed", error);
  }

  if (!deleted) {
    redirect(`/dashboard/projects/${project.id}?delete=failed&t=${Date.now()}`);
  }

  revalidatePath("/dashboard");
  redirect(
    `/dashboard?deleted=${encodeURIComponent(project.name)}&t=${Date.now()}`,
  );
}

/**
 * Starts a picker session and sends the browser to the app origin configured
 * for this environment. The session id is the only credential the app receives;
 * it expires after 30 minutes and can save several steps while active.
 */
export async function startPickerSession(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");

  if (!projectId) {
    redirect("/dashboard");
  }

  const environmentId = String(formData.get("env") ?? "");
  const project = await getProjectForUser(user.id, projectId);

  if (!project) {
    redirect("/dashboard");
  }

  const environment =
    project.environments.find((item) => item.id === environmentId) ??
    project.environments[0];

  if (!environment || !getAppOrigin(environment)) {
    redirect(
      projectSurface(projectId, "install", {
        env: environmentId || environment?.id,
        picker: "no_app_origin",
      }),
    );
  }

  const session = await createPickerSession({
    userId: user.id,
    projectId,
    environmentId: environment.id,
    flowId: String(formData.get("flowId") ?? "") || undefined,
    dashboardOrigin: await getRequestOrigin(),
  });

  if (!session) {
    redirect(
      projectSurface(projectId, "install", {
        env: environment.id,
        picker: "no_app_origin",
      }),
    );
  }

  redirect(session.demoUrl);
}

/**
 * Freezes the current draft steps into an immutable version. The runtime only
 * ever reads `flow_versions`, so editing the draft afterwards cannot change a
 * tour that is already live.
 */
export async function publishFlow(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const environmentId = String(formData.get("environmentId") ?? "");

  if (!projectId || !flowId) {
    redirect("/dashboard");
  }

  const project = await getProjectForUser(user.id, projectId);

  if (!project) {
    redirect("/dashboard");
  }

  const db = getDb();
  const flow = await db.flow.findFirst({
    where: { id: flowId, projectId: project.id },
    select: {
      id: true,
      name: true,
      description: true,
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

  if (!flow) {
    redirect(
      projectSurface(project.id, "tours", {
        env: environmentId,
        publish: "missing",
      }),
    );
  }

  const latest = await db.flowVersion.findFirst({
    where: { flowId: flow.id },
    orderBy: { version: "desc" },
    select: { version: true },
  });

  const publishedAt = new Date();
  const built = buildPublishedDefinition({
    flowId: flow.id,
    name: flow.name,
    description: flow.description,
    activationEvent: flow.activationEvent,
    version: (latest?.version ?? 0) + 1,
    publishedAt,
    steps: flow.steps,
  });

  if (!built.ok) {
    redirect(
      projectSurface(project.id, "tours", {
        env: environmentId,
        publish: built.error,
      }),
    );
  }

  const created = await db.$transaction(async (tx) => {
    const version = await tx.flowVersion.create({
      data: {
        flowId: flow.id,
        version: built.definition.version,
        definition: built.definition,
        publishedAt,
      },
      select: { id: true, version: true },
    });

    await tx.flow.update({
      where: { id: flow.id },
      data: { status: "PUBLISHED", activeVersionId: version.id },
    });

    return version;
  });

  revalidatePath(`/dashboard/projects/${project.id}`, "layout");
  redirect(
    projectSurface(project.id, "tours", {
      env: environmentId,
      published: created.version,
    }),
  );
}

/**
 * Rollback is a pointer change, not a new snapshot: the selected version is
 * already immutable, so live traffic moves to it on the next delivery request.
 */
export async function activateFlowVersion(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const environmentId = String(formData.get("environmentId") ?? "");
  const versionNumber = Number(formData.get("version") ?? 0);

  if (!projectId || !flowId || !Number.isInteger(versionNumber)) {
    redirect("/dashboard");
  }

  const project = await getProjectForUser(user.id, projectId);

  if (!project) {
    redirect("/dashboard");
  }

  const db = getDb();
  const version = await db.flowVersion.findFirst({
    where: { flowId, version: versionNumber, flow: { projectId: project.id } },
    select: { id: true, version: true },
  });

  if (!version) {
    redirect(
      projectSurface(project.id, "tours", {
        env: environmentId,
        activate: "missing",
      }),
    );
  }

  await db.flow.update({
    where: { id: flowId },
    data: { status: "PUBLISHED", activeVersionId: version.id },
  });

  revalidatePath(`/dashboard/projects/${project.id}`, "layout");
  redirect(
    projectSurface(project.id, "tours", {
      env: environmentId,
      activated: version.version,
    }),
  );
}

/**
 * Origins are exact scheme/host/port matches. A path or query is discarded so
 * the stored value is always a canonical origin the browser sends in `Origin`.
 */
function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

async function getEditableEnvironment(
  userId: string,
  projectId: string,
  environmentId: string,
) {
  return getDb().environment.findFirst({
    where: {
      id: environmentId,
      projectId,
      project: { organization: { memberships: { some: { userId } } } },
    },
    select: { id: true, allowedOrigins: true },
  });
}

export async function addAllowedOrigin(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const environmentId = String(formData.get("environmentId") ?? "");
  const origin = normalizeOrigin(String(formData.get("origin") ?? ""));

  if (!projectId || !environmentId) {
    redirect("/dashboard");
  }

  if (!origin) {
    redirect(
      projectSurface(projectId, "install", {
        env: environmentId,
        origin: "Enter an origin like https://app.example.com.",
      }),
    );
  }

  const environment = await getEditableEnvironment(
    user.id,
    projectId,
    environmentId,
  );

  if (!environment) {
    redirect("/dashboard");
  }

  if (!environment.allowedOrigins.includes(origin)) {
    await getDb().environment.update({
      where: { id: environment.id },
      data: { allowedOrigins: { push: origin } },
    });
  }

  revalidatePath(`/dashboard/projects/${projectId}`, "layout");
  redirect(projectSurface(projectId, "install", { env: environmentId, origin: "added" }));
}

export async function removeAllowedOrigin(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const environmentId = String(formData.get("environmentId") ?? "");
  const origin = String(formData.get("origin") ?? "");

  if (!projectId || !environmentId || !origin) {
    redirect("/dashboard");
  }

  const environment = await getEditableEnvironment(
    user.id,
    projectId,
    environmentId,
  );

  if (!environment) {
    redirect("/dashboard");
  }

  await getDb().environment.update({
    where: { id: environment.id },
    data: {
      allowedOrigins: environment.allowedOrigins.filter(
        (item) => item !== origin,
      ),
    },
  });

  revalidatePath(`/dashboard/projects/${projectId}`, "layout");
  redirect(
    projectSurface(projectId, "install", { env: environmentId, origin: "removed" }),
  );
}
