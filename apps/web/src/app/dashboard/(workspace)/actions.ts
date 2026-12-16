"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getWorkspaceForUser } from "@/lib/workspace";
import type { ProjectFormState } from "@/lib/form-state";
import { slugify } from "@/lib/slug";

const projectSchema = z.object({
  name: z.string().trim().min(2).max(80),
});

const ENVIRONMENT_KINDS = ["DEVELOPMENT", "STAGING", "PRODUCTION"] as const;

async function findAvailableProjectSlug(
  organizationId: string,
  base: string,
): Promise<string> {
  const db = getDb();
  const root = slugify(base);

  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const candidate = attempt === 1 ? root : `${root}-${attempt}`;
    const existing = await db.project.findUnique({
      where: {
        organizationId_slug: { organizationId, slug: candidate },
      },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }
  }

  return `${root}-${Date.now().toString(36)}`;
}

export async function createProject(
  _previousState: ProjectFormState,
  formData: FormData,
): Promise<ProjectFormState> {
  const user = await requireUser();
  const workspace = await getWorkspaceForUser(user.id);

  if (!workspace) {
    return { error: "Create a workspace before adding a project." };
  }

  const parsed = projectSchema.safeParse({ name: formData.get("name") });

  if (!parsed.success) {
    return { error: "Use a project name between 2 and 80 characters." };
  }

  const slug = await findAvailableProjectSlug(
    workspace.organization.id,
    parsed.data.name,
  );
  const db = getDb();

  let projectId: string;

  try {
    projectId = await db.$transaction(async (transaction) => {
      const project = await transaction.project.create({
        data: {
          name: parsed.data.name,
          slug,
          organizationId: workspace.organization.id,
        },
        select: { id: true },
      });

      for (const kind of ENVIRONMENT_KINDS) {
        await transaction.environment.create({
          data: { projectId: project.id, kind },
        });
      }

      return project.id;
    });
  } catch (error) {
    console.error("[projects] create failed", error);
    return { error: "Could not create the project. Please try again." };
  }

  revalidatePath("/dashboard");
  // A new project has nothing to look at yet; land where the first useful
  // action is, with the environment's key and snippet already on screen.
  redirect(`/dashboard/projects/${projectId}/install`);
}
