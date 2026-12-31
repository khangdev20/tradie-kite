ALTER TABLE "enquiries" ALTER COLUMN "site_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "enquiries" DROP CONSTRAINT IF EXISTS "enquiries_site_fk";
--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_site_fk"
  FOREIGN KEY ("org_id", "site_id") REFERENCES "public"."sites"("org_id", "id")
  ON DELETE SET NULL ("site_id") ON UPDATE NO ACTION;
--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN IF NOT EXISTS "intake_channel" text DEFAULT 'panel_manual' NOT NULL;
--> statement-breakpoint
UPDATE "enquiries" SET "intake_channel" = 'website' WHERE "site_id" IS NOT NULL;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'enquiries_intake_channel_check'
  ) THEN
    ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_intake_channel_check"
      CHECK ("intake_channel" IN ('website', 'panel_manual', 'panel_link', 'missed_call'));
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN IF NOT EXISTS "suburb" text;
--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN IF NOT EXISTS "address" text;
--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN IF NOT EXISTS "quote_id" uuid;
