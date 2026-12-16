import "server-only";

import { isDeliveryEntitled } from "@/lib/billing";
import { isWorkspaceOverUserLimit } from "@/lib/usage";

/**
 * One question, asked by the delivery endpoint and by the dashboard: may this
 * workspace show tours right now?
 *
 * Two independent things can pause it — no active plan, or a month already at
 * the plan's user ceiling — and the caller needs to know which, because one is
 * fixed in billing and the other by waiting for the first of the month.
 */
export type DeliveryPauseReason = "billing" | "usage";

export type DeliveryState =
  | { paused: false; reason: null }
  | { paused: true; reason: DeliveryPauseReason };

export async function getDeliveryState(
  organizationId: string,
): Promise<DeliveryState> {
  // Billing first: it is one indexed row, and a workspace that may not serve
  // tours at all should not pay for the usage count.
  if (!(await isDeliveryEntitled(organizationId))) {
    return { paused: true, reason: "billing" };
  }

  if (await isWorkspaceOverUserLimit(organizationId)) {
    return { paused: true, reason: "usage" };
  }

  return { paused: false, reason: null };
}
