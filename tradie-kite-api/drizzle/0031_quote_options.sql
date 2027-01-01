-- NULL denotes a fixed-price quote. Never infer registration from a rounded GST amount.
ALTER TABLE "quotes" ADD COLUMN "option_gst_registered" boolean;
--> statement-breakpoint
ALTER TABLE "quote_items"
  ADD COLUMN "is_optional" boolean NOT NULL DEFAULT false,
  ADD COLUMN "is_selected" boolean NOT NULL DEFAULT true,
  ADD COLUMN "option_group" text,
  ADD CONSTRAINT "quote_items_option_check" CHECK (
    option_group IS NULL OR (NOT is_optional AND option_group IN ('good', 'better', 'best'))
  );
