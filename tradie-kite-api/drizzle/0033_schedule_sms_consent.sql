ALTER TABLE org_sms_preferences
  ADD COLUMN schedule_consent_at timestamptz,
  ADD COLUMN schedule_consent_source text,
  ADD COLUMN schedule_consent_version text;
