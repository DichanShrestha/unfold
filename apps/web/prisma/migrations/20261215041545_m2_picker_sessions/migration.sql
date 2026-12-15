-- CreateTable
CREATE TABLE "picker_sessions" (
    "id" TEXT NOT NULL,
    "environment_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "flow_id" TEXT NOT NULL,
    "created_by_user_id" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "dashboard_origin" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "picker_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "picker_sessions_project_id_idx" ON "picker_sessions"("project_id");

-- CreateIndex
CREATE INDEX "picker_sessions_expires_at_idx" ON "picker_sessions"("expires_at");

-- AddForeignKey
ALTER TABLE "picker_sessions" ADD CONSTRAINT "picker_sessions_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "picker_sessions" ADD CONSTRAINT "picker_sessions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "picker_sessions" ADD CONSTRAINT "picker_sessions_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "flows"("id") ON DELETE CASCADE ON UPDATE CASCADE;
