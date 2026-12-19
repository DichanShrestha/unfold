-- Launcher opens have no flow or run, so they live in their own narrow table
-- instead of inflating the flow funnel.
CREATE TABLE "launcher_events" (
    "id" TEXT NOT NULL,
    "event_key" TEXT NOT NULL,
    "environment_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "route" TEXT,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "launcher_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "launcher_events_event_key_key" ON "launcher_events"("event_key");
CREATE INDEX "launcher_events_environment_id_name_received_at_idx" ON "launcher_events"("environment_id", "name", "received_at");
CREATE INDEX "launcher_events_project_id_received_at_idx" ON "launcher_events"("project_id", "received_at");

ALTER TABLE "launcher_events" ADD CONSTRAINT "launcher_events_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "launcher_events" ADD CONSTRAINT "launcher_events_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
