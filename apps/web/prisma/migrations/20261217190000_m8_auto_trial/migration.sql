-- Every workspace starts with one cardless 14-day trial at signup. Existing
-- workspaces get the trial dated from their original creation, so workspaces
-- created during the beta are not charged retroactively.
ALTER TABLE "organizations" ADD COLUMN "trial_ends_at" TIMESTAMP(3);

UPDATE "organizations"
SET "trial_ends_at" = "created_at" + INTERVAL '14 days'
WHERE "trial_ends_at" IS NULL;
