-- CreateIndex
CREATE INDEX "flow_events_project_id_received_at_idx" ON "flow_events"("project_id", "received_at");
