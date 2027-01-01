ALTER TABLE "parts_library_items"
  ADD COLUMN "item_kind" text NOT NULL DEFAULT 'MATERIAL',
  ADD COLUMN "gst_included" boolean NOT NULL DEFAULT true,
  ADD COLUMN "kit_lines" jsonb,
  ADD CONSTRAINT "parts_library_items_kind_check" CHECK (
    item_kind IN ('LABOUR', 'MATERIAL', 'KIT') AND
    CASE WHEN item_kind = 'KIT' THEN
      kit_lines IS NOT NULL AND jsonb_typeof(kit_lines) = 'array' AND jsonb_array_length(kit_lines) BETWEEN 2 AND 50
    ELSE kit_lines IS NULL END
  );
--> statement-breakpoint
CREATE INDEX "parts_org_active_name_idx" ON "parts_library_items" ("org_id", "name", "id") WHERE "is_active";
