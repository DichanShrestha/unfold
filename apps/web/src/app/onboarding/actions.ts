"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ensureUserProfile, requireUser } from "@/lib/auth";
import { trialEndsAtFrom } from "@/lib/billing";
import { getDb } from "@/lib/db";
import { getWorkspaceForUser } from "@/lib/workspace";
import type { OrganizationFormState } from "@/lib/form-state";
import { slugify } from "@/lib/slug";

const organizationSchema = z.object({
  name: z.string().trim().min(2).max(60),
});

async function findAvailableSlug(base: string): Promise<string> {
  const db = getDb();
  const root = slugify(base);

  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const candidate = attempt === 1 ? root : `${root}-${attempt}`;
    const existing = await db.organization.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }
  }

  return `${root}-${Date.now().toString(36)}`;
}

export async function createOrganization(
  _previousState: OrganizationFormState,
  formData: FormData,
): Promise<OrganizationFormState> {
  const user = await requireUser();

  const parsed = organizationSchema.safeParse({
    name: formData.get("name"),
  });

  if (!parsed.success) {
    return { error: "Use a workspace name between 2 and 60 characters." };
  }

  await ensureUserProfile(user);

  const existingWorkspace = await getWorkspaceForUser(user.id);

  if (existingWorkspace) {
    redirect("/dashboard");
  }

  const slug = await findAvailableSlug(parsed.data.name);
  const db = getDb();

  try {
    await db.$transaction(async (transaction) => {
      const organization = await transaction.organization.create({
        data: {
          name: parsed.data.name,
          slug,
          // The 14-day cardless trial begins with the workspace, right after
          // the first sign-up, rather than waiting for a checkout click.
          trialEndsAt: trialEndsAtFrom(),
        },
        select: { id: true },
      });

      await transaction.membership.create({
        data: {
          userId: user.id,
          organizationId: organization.id,
          role: "OWNER",
        },
      });
    });
  } catch (error) {
    console.error("[organizations] create failed", error);
    return { error: "Could not create the workspace. Please try again." };
  }

  revalidatePath("/dashboard");
  redirect("/dashboard");
}
