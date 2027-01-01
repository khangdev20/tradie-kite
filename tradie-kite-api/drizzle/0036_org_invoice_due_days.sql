-- ADR-0176 Stage 2: Organisation default invoice payment terms (7, 14, or 30 days)
-- and optimistic concurrency revision for owner settings updates.
ALTER TABLE organisations
  ADD COLUMN IF NOT EXISTS default_invoice_due_days integer NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS settings_revision integer NOT NULL DEFAULT 0;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'organisations_default_invoice_due_days_check'
  ) THEN
    ALTER TABLE organisations
      ADD CONSTRAINT organisations_default_invoice_due_days_check
      CHECK (default_invoice_due_days IN (7, 14, 30));
  END IF;
END $$;
