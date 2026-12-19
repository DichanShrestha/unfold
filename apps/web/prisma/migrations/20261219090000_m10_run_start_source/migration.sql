-- How a run was started: automatic route match, explicit manual start, or the
-- in-app help launcher. Existing runs were all automatic.
ALTER TABLE "flow_runs" ADD COLUMN "start_source" TEXT NOT NULL DEFAULT 'automatic';
