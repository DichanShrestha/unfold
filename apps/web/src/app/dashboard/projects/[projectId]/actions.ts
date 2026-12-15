"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createPickerSession, getDemoOrigin } from "@/lib/picker";
import { getRequestOrigin } from "@/lib/request-origin";

async function demoIsReachable(origin: string): Promise<boolean> {
  try {
    const response = await fetch(origin, {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });

    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Starts a single-use picker session and sends the browser to the customer app.
 * The session id is the only credential the app receives; it expires after 30
 * minutes and cannot be replayed.
 */
export async function startPickerSession(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");

  if (!projectId) {
    redirect("/dashboard");
  }

  const demoOrigin = getDemoOrigin();

  if (!(await demoIsReachable(demoOrigin))) {
    redirect(`/dashboard/projects/${projectId}?picker=demo_unreachable`);
  }

  const session = await createPickerSession({
    userId: user.id,
    projectId,
    dashboardOrigin: await getRequestOrigin(),
  });

  if (!session) {
    redirect("/dashboard");
  }

  redirect(session.demoUrl);
}
