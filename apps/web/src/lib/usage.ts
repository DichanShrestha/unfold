import "server-only";

import { getDb } from "@/lib/db";
import { pricing } from "@/lib/pricing";

/**
 * The plan's monthly active-user limit, measured the same way the pricing page
 * describes it: one person who saw a tour in the calendar month, counted once,
 * across every environment in the workspace. The count comes from the runtime
 * event stream, so it is the same data the analytics screens read.
 */

const OVER_LIMIT_TTL_MS = 60 * 1000;

export function currentMonthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function nextMonthStart(now = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
  );
}

export function monthLabel(now = new Date()): string {
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(currentMonthStart(now));
}

export async function countMonthlyActiveUsers(
  organizationId: string,
  now = new Date(),
): Promise<number> {
  const rows = await getDb().$queryRaw<Array<{ count: bigint | number }>>`
    SELECT COUNT(DISTINCT e."anonymous_id") AS "count"
    FROM "flow_events" e
    JOIN "projects" p ON p."id" = e."project_id"
    WHERE p."organization_id" = ${organizationId}
      AND e."received_at" >= ${currentMonthStart(now)}
      AND e."received_at" < ${nextMonthStart(now)}
  `;

  return Number(rows[0]?.count ?? 0);
}

export type MonthlyUsage = {
  count: number;
  limit: number;
  percent: number;
  overLimit: boolean;
  label: string;
  resetsAt: Date;
};

export async function getMonthlyUsage(
  organizationId: string,
  now = new Date(),
): Promise<MonthlyUsage> {
  const count = await countMonthlyActiveUsers(organizationId, now);

  return {
    count,
    limit: pricing.monthlyActiveUsers,
    percent: Math.min(100, Math.round((count / pricing.monthlyActiveUsers) * 100)),
    overLimit: count >= pricing.monthlyActiveUsers,
    label: monthLabel(now),
    resetsAt: nextMonthStart(now),
  };
}

/**
 * Delivery asks this on every flow fetch. The expensive part is one indexed
 * COUNT; the answer is cached for a minute per workspace, because pausing is a
 * monthly condition and a visitor who arrives in that minute gains nothing by
 * being told immediately.
 */
const overLimitCache = new Map<string, { checkedAt: number; over: boolean }>();

export async function isWorkspaceOverUserLimit(
  organizationId: string,
): Promise<boolean> {
  const cached = overLimitCache.get(organizationId);

  if (cached && Date.now() - cached.checkedAt < OVER_LIMIT_TTL_MS) {
    return cached.over;
  }

  const count = await countMonthlyActiveUsers(organizationId);
  const over = count >= pricing.monthlyActiveUsers;

  overLimitCache.set(organizationId, { checkedAt: Date.now(), over });

  return over;
}
