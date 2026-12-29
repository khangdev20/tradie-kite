-- ADR-0119. Numbered invoices keep the issuer's identity even after an org profile edit.
-- Historical documents have no reliable snapshot. Leave their fields nullable.
ALTER TABLE invoices ADD COLUMN abn_at_issue text, ADD COLUMN issuer_name_at_issue text;
--> statement-breakpoint
-- Install the replacement constraint before relaxing the old one. Preserve every VOID row.
CREATE UNIQUE INDEX invoices_active_job_key ON invoices (job_id) WHERE status <> 'VOID';
--> statement-breakpoint
ALTER TABLE invoices DROP CONSTRAINT invoices_job_id_unique;
--> statement-breakpoint
CREATE INDEX invoices_org_customer_history_idx ON invoices (org_id, customer_id, created_at, id);
