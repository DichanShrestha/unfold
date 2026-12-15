-- AlterTable
ALTER TABLE "flows" ADD COLUMN     "active_version_id" TEXT;

-- CreateTable
CREATE TABLE "flow_runs" (
    "id" TEXT NOT NULL,
    "environment_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "flow_id" TEXT NOT NULL,
    "flow_version" INTEGER NOT NULL,
    "anonymous_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "current_step_id" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL,
    "last_seen_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "flow_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flow_events" (
    "id" TEXT NOT NULL,
    "event_key" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "environment_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "flow_id" TEXT NOT NULL,
    "flow_version" INTEGER NOT NULL,
    "step_id" TEXT,
    "name" TEXT NOT NULL,
    "anonymous_id" TEXT NOT NULL,
    "route" TEXT,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB,

    CONSTRAINT "flow_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "flow_runs_environment_id_flow_id_idx" ON "flow_runs"("environment_id", "flow_id");

-- CreateIndex
CREATE INDEX "flow_runs_flow_id_flow_version_idx" ON "flow_runs"("flow_id", "flow_version");

-- CreateIndex
CREATE INDEX "flow_runs_last_seen_at_idx" ON "flow_runs"("last_seen_at");

-- CreateIndex
CREATE UNIQUE INDEX "flow_events_event_key_key" ON "flow_events"("event_key");

-- CreateIndex
CREATE INDEX "flow_events_flow_id_flow_version_name_idx" ON "flow_events"("flow_id", "flow_version", "name");

-- CreateIndex
CREATE INDEX "flow_events_flow_id_step_id_idx" ON "flow_events"("flow_id", "step_id");

-- CreateIndex
CREATE INDEX "flow_events_received_at_idx" ON "flow_events"("received_at");

-- CreateIndex
CREATE UNIQUE INDEX "flows_active_version_id_key" ON "flows"("active_version_id");

-- AddForeignKey
ALTER TABLE "flows" ADD CONSTRAINT "flows_active_version_id_fkey" FOREIGN KEY ("active_version_id") REFERENCES "flow_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flow_runs" ADD CONSTRAINT "flow_runs_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flow_runs" ADD CONSTRAINT "flow_runs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flow_runs" ADD CONSTRAINT "flow_runs_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "flows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flow_events" ADD CONSTRAINT "flow_events_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "flow_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flow_events" ADD CONSTRAINT "flow_events_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flow_events" ADD CONSTRAINT "flow_events_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flow_events" ADD CONSTRAINT "flow_events_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "flows"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill the active pointer for already-published flows.
UPDATE "flows" f
SET "active_version_id" = (
  SELECT v."id" FROM "flow_versions" v
  WHERE v."flow_id" = f."id"
  ORDER BY v."version" DESC
  LIMIT 1
)
WHERE f."status" = 'PUBLISHED' AND f."active_version_id" IS NULL;
