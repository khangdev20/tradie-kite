ALTER TABLE "quotes" ADD COLUMN "enquiry_id" uuid;
--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_org_enquiry_key" UNIQUE ("org_id", "enquiry_id");
