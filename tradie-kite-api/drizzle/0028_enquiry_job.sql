-- Old proposals remain valid. No guessing or merging historical jobs.
ALTER TABLE "quotes" ADD COLUMN "enquiry_job" jsonb;
--> statement-breakpoint
CREATE INDEX "jobs_waiting_by_org" ON "jobs" ("org_id","created_at","id")
  WHERE "scheduled_at" IS NULL AND "status" = 'UPCOMING';
