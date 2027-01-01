-- ADR-0173. A compliance token identifies a profile, never a file or a job.
ALTER TABLE customer_link_tokens
  ADD COLUMN profile_id uuid,
  DROP CONSTRAINT customer_link_tokens_purpose_check,
  ADD CONSTRAINT customer_links_org_profile_fk FOREIGN KEY (org_id,profile_id) REFERENCES profiles(org_id,id) ON DELETE CASCADE,
  ADD CONSTRAINT customer_link_tokens_purpose_check CHECK (
    num_nonnulls(target_id,quote_id,invoice_id,profile_id) = 1 AND
    ((purpose IN ('track','review') AND target_id IS NOT NULL)
      OR (purpose = 'quote' AND quote_id IS NOT NULL)
      OR (purpose = 'pay' AND invoice_id IS NOT NULL)
      OR (purpose = 'compliance' AND profile_id IS NOT NULL))
  );
--> statement-breakpoint
CREATE UNIQUE INDEX customer_links_compliance ON customer_link_tokens(org_id,profile_id)
  WHERE profile_id IS NOT NULL AND revoked_at IS NULL;
--> statement-breakpoint
ALTER POLICY customer_links_org ON customer_link_tokens WITH CHECK (
  org_id = app_private.org_context() AND (
    EXISTS (SELECT FROM jobs j WHERE j.id = target_id AND j.org_id = customer_link_tokens.org_id)
    OR EXISTS (SELECT FROM quotes q WHERE q.id = customer_link_tokens.quote_id AND q.org_id = customer_link_tokens.org_id)
    OR EXISTS (SELECT FROM invoices i WHERE i.id = customer_link_tokens.invoice_id AND i.org_id = customer_link_tokens.org_id)
    OR EXISTS (SELECT FROM profiles p WHERE p.id = customer_link_tokens.profile_id AND p.org_id = customer_link_tokens.org_id)
  )
);
--> statement-breakpoint
GRANT CREATE ON SCHEMA app_private TO tm_core_lookup;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_private.resolve_document_link(digest text, kind text)
RETURNS TABLE(org_id uuid, target_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT l.org_id, coalesce(l.invoice_id,l.quote_id,l.profile_id) FROM public.customer_link_tokens l
  WHERE kind IN ('pay','quote','compliance') AND l.purpose = kind AND l.token_hash = digest
    AND l.revoked_at IS NULL AND l.expires_at > now()
$$;
--> statement-breakpoint
ALTER FUNCTION app_private.resolve_document_link(text,text) OWNER TO tm_core_lookup;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA app_private FROM tm_core_lookup;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_private.resolve_document_link(text,text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_private.resolve_document_link(text,text) TO tm_core_runtime;
--> statement-breakpoint
ALTER TABLE organisations
  ADD COLUMN google_review_url text,
  ADD COLUMN auto_review_enabled_at timestamptz,
  ADD COLUMN review_settings_revision integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE org_sms_preferences
  ADD COLUMN review_consent_at timestamptz,
  ADD COLUMN review_consent_source text,
  ADD COLUMN review_consent_version text;
--> statement-breakpoint
-- No backfill. Only a new settlement can schedule a message.
ALTER TABLE invoices
  ADD COLUMN review_due_at timestamptz,
  ADD COLUMN review_recipient_hash text,
  ADD COLUMN review_state text CHECK (review_state IN ('scheduled','claimed','submitted','suppressed'));
--> statement-breakpoint
CREATE INDEX invoices_review_due ON invoices(org_id, review_due_at) WHERE review_state = 'scheduled';
