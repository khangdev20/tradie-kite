ALTER TABLE organisations ADD COLUMN missed_call_sms_enabled_at timestamptz,
  ADD COLUMN missed_call_sms_revision integer NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE org_sms_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  phone_hash text NOT NULL,
  key_version text NOT NULL,
  stopped_at timestamptz,
  stop_source text,
  consent_at timestamptz,
  consent_source text,
  consent_purpose text,
  consent_version text,
  reserved_at timestamptz,
  uncertain_id uuid,
  CONSTRAINT sms_org_phone UNIQUE (org_id, phone_hash),
  CONSTRAINT sms_stop_source CHECK ((stopped_at IS NULL) = (stop_source IS NULL)),
  CONSTRAINT sms_consent_proof CHECK (consent_at IS NULL OR
    (consent_source IS NOT NULL AND consent_purpose IS NOT NULL AND consent_version IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE org_sms_preferences ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE org_sms_preferences FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY migration_access ON org_sms_preferences TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY tenant_access ON org_sms_preferences TO tm_core_runtime, tm_core_worker
  USING (org_id = app_private.org_context()) WITH CHECK (org_id = app_private.org_context());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON org_sms_preferences TO tm_core_runtime, tm_core_worker;
--> statement-breakpoint
CREATE INDEX sms_org_key_version ON org_sms_preferences (org_id, key_version);
