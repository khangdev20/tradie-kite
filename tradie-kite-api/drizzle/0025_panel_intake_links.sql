ALTER TYPE "public"."job_source" ADD VALUE IF NOT EXISTS 'PANEL';
--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN IF NOT EXISTS "intake_enabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN IF NOT EXISTS "intake_key" text;
--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN IF NOT EXISTS "intake_key_version" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN IF NOT EXISTS "intake_key_rotated_at" timestamp with time zone;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "organisations_intake_key_unique_idx"
  ON "organisations" USING btree ("intake_key") WHERE ("intake_key" IS NOT NULL);
