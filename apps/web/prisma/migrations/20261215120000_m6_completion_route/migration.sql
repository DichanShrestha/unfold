-- Milestone 6: route-based step completion.
--
-- `completion_event` already held the name a host app emits. Route completion
-- needs one more optional value: the same-origin path that ends the step.
ALTER TABLE "flow_steps" ADD COLUMN "completion_route" TEXT;
