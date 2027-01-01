-- Legacy 'sent' events only attest that a link was issued. Never infer a send from them.
ALTER TABLE quotes
  ADD COLUMN sent_at timestamptz,
  ADD COLUMN nudge_count integer NOT NULL DEFAULT 0 CHECK (nudge_count BETWEEN 0 AND 2),
  ADD COLUMN last_nudged_at timestamptz,
  ADD COLUMN nudge_pending uuid;
--> statement-breakpoint
UPDATE quotes AS q SET nudge_count = history.n, last_nudged_at = history.last_at
FROM (SELECT org_id, entity_id, least(count(*), 2)::integer AS n, max(at) AS last_at
      FROM audit_log WHERE action = 'quote.nudged' AND entity = 'quote' GROUP BY org_id, entity_id) history
WHERE q.org_id = history.org_id AND q.id = history.entity_id;
--> statement-breakpoint
CREATE INDEX quotes_waiting_reminder ON quotes(org_id, sent_at, id)
  WHERE status = 'sent' AND sent_at IS NOT NULL AND nudge_count < 2;
--> statement-breakpoint
ALTER TABLE org_sms_preferences
  ADD COLUMN quote_consent_at timestamptz,
  ADD COLUMN quote_consent_source text,
  ADD COLUMN quote_consent_version text;
