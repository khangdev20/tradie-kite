-- ADR-0096. Drain active commutes and deploy compatible clients before cutover.
DO $$ BEGIN
  IF EXISTS (SELECT FROM jobs WHERE tracking_token IS NOT NULL AND status = 'COMMUTING'
             AND (tracking_token_expires_at IS NULL OR tracking_token_expires_at > now())) THEN
    RAISE EXCEPTION 'Wait for active legacy tracking links to expire';
  END IF;
END $$;
--> statement-breakpoint
DROP FUNCTION app_private.tracking_org(text,uuid);
--> statement-breakpoint
DROP POLICY lookup_tracking ON jobs;
--> statement-breakpoint
REVOKE SELECT (tracking_token,tracking_token_expires_at) ON jobs FROM tm_core_lookup;
--> statement-breakpoint
UPDATE jobs SET tracking_token = NULL, tracking_token_expires_at = NULL WHERE tracking_token IS NOT NULL OR tracking_token_expires_at IS NOT NULL;
--> statement-breakpoint
ALTER TABLE jobs ADD CONSTRAINT no_plain_tracking CHECK (tracking_token IS NULL AND tracking_token_expires_at IS NULL);
--> statement-breakpoint
CREATE TABLE customer_link_tokens (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  org_id uuid NOT NULL REFERENCES organisations(id),
  target_id uuid NOT NULL,
  CONSTRAINT customer_links_org_job_fk FOREIGN KEY (org_id,target_id) REFERENCES jobs(org_id,id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('track','review')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_used_at timestamptz
);
--> statement-breakpoint
CREATE INDEX customer_links_target ON customer_link_tokens(org_id,target_id,purpose) WHERE revoked_at IS NULL;
--> statement-breakpoint
ALTER TABLE customer_link_tokens ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (revoked_at,last_used_at) ON customer_link_tokens TO tm_core_runtime;
--> statement-breakpoint
CREATE POLICY customer_links_org ON customer_link_tokens TO tm_core_runtime
  USING (org_id = app_private.org_context())
  WITH CHECK (org_id = app_private.org_context() AND EXISTS (
    SELECT FROM jobs j WHERE j.id = target_id AND j.org_id = customer_link_tokens.org_id));
--> statement-breakpoint
GRANT SELECT ON customer_link_tokens TO tm_core_lookup;
--> statement-breakpoint
CREATE POLICY lookup_link ON customer_link_tokens FOR SELECT TO tm_core_lookup USING (true);
--> statement-breakpoint
GRANT CREATE ON SCHEMA app_private TO tm_core_lookup;
--> statement-breakpoint
CREATE FUNCTION app_private.resolve_customer_link(digest text, kind text, expected_job uuid)
RETURNS TABLE(org_id uuid, target_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT l.org_id,l.target_id FROM public.customer_link_tokens l
  WHERE l.token_hash = digest AND l.purpose = kind AND l.revoked_at IS NULL AND l.expires_at > now()
    AND (l.target_id = expected_job OR (kind = 'track' AND expected_job IS NULL))
$$;
--> statement-breakpoint
ALTER FUNCTION app_private.resolve_customer_link(text,text,uuid) OWNER TO tm_core_lookup;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA app_private FROM tm_core_lookup;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_private.resolve_customer_link(text,text,uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_private.resolve_customer_link(text,text,uuid) TO tm_core_runtime;
--> statement-breakpoint
CREATE FUNCTION app_private.revoke_job_links() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  UPDATE public.customer_link_tokens SET revoked_at = now()
    WHERE org_id = OLD.org_id AND target_id = OLD.id AND revoked_at IS NULL;
  RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_private.revoke_job_links() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER cancel_job_links AFTER UPDATE OF status,tradie_id,org_id ON jobs
FOR EACH ROW WHEN (NEW.status = 'CANCELLED' OR OLD.tradie_id <> NEW.tradie_id OR OLD.org_id <> NEW.org_id)
EXECUTE FUNCTION app_private.revoke_job_links();
