import { connection } from "next/server";
import { getDb } from "@/lib/db";
import { isAuthConfigured } from "@/lib/env";
import { SCHEMA_VERSION } from "@onboarding/schemas";

const EXPECTED_TABLES = [
  "organizations",
  "memberships",
  "users",
  "projects",
  "environments",
  "end_users",
  "flows",
  "flow_steps",
  "flow_versions",
  "picker_sessions",
  "preview_sessions",
  "flow_runs",
  "flow_events",
  "billing_customers",
  "subscriptions",
  "billing_events",
] as const;

type TableCount = { count: number };

export async function GET() {
  // Stop prerendering before touching the database so builds never need a live
  // connection.
  await connection();

  const checkedAt = new Date().toISOString();
  const authConfigured = isAuthConfigured();

  try {
    const startedAt = performance.now();
    const db = getDb();

    await db.$queryRaw`SELECT 1`;

    const [row] = await db.$queryRaw<TableCount[]>`
      SELECT COUNT(*)::int AS count
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = ANY(${EXPECTED_TABLES})
    `;

    const tables = row?.count ?? 0;
    const latencyMs = Math.round(performance.now() - startedAt);
    const schemaReady = tables === EXPECTED_TABLES.length;

    return Response.json(
      {
        status: schemaReady ? "ok" : "degraded",
        checkedAt,
        database: {
          status: "connected",
          latencyMs,
          tables,
          expectedTables: EXPECTED_TABLES.length,
        },
        auth: { configured: authConfigured },
        contract: { schemaVersion: SCHEMA_VERSION },
      },
      { status: schemaReady ? 200 : 503 },
    );
  } catch (error) {
    console.error("[health] database check failed", error);

    return Response.json(
      {
        status: "degraded",
        checkedAt,
        database: {
          status: "unreachable",
          error: "Database unreachable. Check DATABASE_URL and migrations.",
        },
        auth: { configured: authConfigured },
        contract: { schemaVersion: SCHEMA_VERSION },
      },
      { status: 503 },
    );
  }
}
