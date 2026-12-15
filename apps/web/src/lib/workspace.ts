import "server-only";

import { redirect } from "next/navigation";
import { ensureUserProfile, requireUser, type AuthUser } from "@/lib/auth";
import { getWorkspaceForUser, type Workspace } from "@/lib/tenancy";

export {
  getProjectForUser,
  getWorkspaceForUser,
  listDraftFlowsForProject,
  listProjectsForUser,
} from "@/lib/tenancy";
export type {
  DraftFlowSummary,
  DraftStepSummary,
  FlowVersionSummary,
  ProjectDetail,
  ProjectSummary,
  Workspace,
} from "@/lib/tenancy";

/**
 * Every dashboard page and Server Function goes through this. Authorization is
 * always derived from the membership row, never from a value supplied by the
 * browser.
 */
export async function requireWorkspace(): Promise<{
  user: AuthUser;
  workspace: Workspace;
}> {
  const user = await requireUser();
  await ensureUserProfile(user);

  const workspace = await getWorkspaceForUser(user.id);

  if (!workspace) {
    redirect("/onboarding");
  }

  return { user, workspace };
}
