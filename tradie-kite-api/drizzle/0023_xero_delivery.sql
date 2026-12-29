-- ADR-0123. Old authorisations did not identify a Core organisation.
-- Keep their history but require fresh consent before exporting any records.
ALTER TABLE xero_connections
  ADD COLUMN org_id uuid UNIQUE REFERENCES organisations(id),
  ADD COLUMN retry_at timestamptz,
  ADD COLUMN failures integer NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE xero_connections SET disconnected_at = COALESCE(disconnected_at, now()), access_token = '', refresh_token = '';
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN xero_pending boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE expenses ADD COLUMN xero_pending boolean NOT NULL DEFAULT false,
  ADD COLUMN xero_transaction_id text UNIQUE;
--> statement-breakpoint
CREATE INDEX invoices_xero_pending_idx ON invoices(org_id, updated_at) WHERE xero_pending;
--> statement-breakpoint
CREATE INDEX expenses_xero_pending_idx ON expenses(org_id, updated_at) WHERE xero_pending;
--> statement-breakpoint
-- Record work atomically even on a webhook or offline replay. Only mark new
-- changes after consent. No old records are bulk-exported on connect.
CREATE FUNCTION app_private.mark_xero_pending() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.xero_connections c WHERE c.org_id = NEW.org_id AND c.disconnected_at IS NULL) THEN
    NEW.xero_pending := true;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER invoice_xero_insert BEFORE INSERT ON invoices FOR EACH ROW
  WHEN (NEW.status IN ('SENT', 'OVERDUE', 'PAID'))
  EXECUTE FUNCTION app_private.mark_xero_pending();
--> statement-breakpoint
CREATE TRIGGER invoice_xero_change BEFORE UPDATE OF status ON invoices FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('SENT', 'PAID', 'VOID'))
  EXECUTE FUNCTION app_private.mark_xero_pending();
--> statement-breakpoint
CREATE TRIGGER expense_xero_change BEFORE INSERT OR UPDATE OF supplier, category, amount_cents, gst_cents, spent_on, deleted_at ON expenses
  FOR EACH ROW EXECUTE FUNCTION app_private.mark_xero_pending();
