-- ADR-0173. One service cycle is anchored to the completed job, even across retries.
ALTER TABLE service_reminders
  ADD COLUMN source_job_id uuid,
  ADD COLUMN quiet boolean NOT NULL DEFAULT false,
  ADD COLUMN pending_at timestamptz,
  ALTER COLUMN job_type_id DROP NOT NULL,
  ADD CONSTRAINT service_reminders_source_fk FOREIGN KEY (org_id,source_job_id) REFERENCES jobs(org_id,id),
  ADD CONSTRAINT service_reminders_source_key UNIQUE (org_id,source_job_id),
  ADD CONSTRAINT service_reminders_source_check CHECK (job_type_id IS NOT NULL OR source_job_id IS NOT NULL OR quiet);
--> statement-breakpoint
CREATE UNIQUE INDEX service_reminders_quiet_cycle ON service_reminders(org_id,customer_id,due_on) WHERE quiet;
--> statement-breakpoint
ALTER TABLE org_sms_preferences
  ADD COLUMN service_consent_at timestamptz,
  ADD COLUMN service_consent_source text,
  ADD COLUMN service_consent_version text,
  ADD COLUMN last_service_sms_at timestamptz;
--> statement-breakpoint
CREATE INDEX jobs_repeat_completed ON jobs (org_id,customer_id,job_type_id,completed_at DESC)
  WHERE status IN ('COMPLETED','INVOICED');
--> statement-breakpoint
CREATE INDEX audit_last_invoice_reminder ON audit_log (org_id,entity_id,at DESC)
  WHERE action='invoice.reminded' AND entity='invoice';
