-- Milestone 7: draft preview capabilities.
--
-- A preview session is a short-lived, reusable bearer token that lets the
-- customer's app fetch the draft definition. It is not a published version and
-- never writes one.
CREATE TABLE "preview_sessions" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "flow_id" TEXT NOT NULL,
    "created_by_user_id" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "dashboard_origin" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "preview_sessions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "preview_sessions_project_id_idx" ON "preview_sessions"("project_id");
CREATE INDEX "preview_sessions_expires_at_idx" ON "preview_sessions"("expires_at");

ALTER TABLE "preview_sessions" ADD CONSTRAINT "preview_sessions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "preview_sessions" ADD CONSTRAINT "preview_sessions_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "flows"("id") ON DELETE CASCADE ON UPDATE CASCADE;
