-- ADR-0120, ADR-0122. Keep all existing tracking/review foreign keys intact.
ALTER TABLE customer_link_tokens
  ALTER COLUMN target_id DROP NOT NULL,
  ADD COLUMN quote_id uuid,
  ADD COLUMN invoice_id uuid,
  DROP CONSTRAINT customer_link_tokens_purpose_check,
  ADD CONSTRAINT customer_links_org_quote_fk FOREIGN KEY (org_id, quote_id) REFERENCES quotes(org_id,id) ON DELETE CASCADE,
  ADD CONSTRAINT customer_links_org_invoice_fk FOREIGN KEY (org_id, invoice_id) REFERENCES invoices(org_id,id) ON DELETE CASCADE,
  ADD CONSTRAINT customer_link_tokens_purpose_check CHECK (
    num_nonnulls(target_id,quote_id,invoice_id) = 1 AND
    ((purpose IN ('track','review') AND target_id IS NOT NULL)
      OR (purpose = 'quote' AND quote_id IS NOT NULL)
      OR (purpose = 'pay' AND invoice_id IS NOT NULL))
  );
--> statement-breakpoint
CREATE INDEX customer_links_quote ON customer_link_tokens(org_id,quote_id) WHERE quote_id IS NOT NULL AND revoked_at IS NULL;
--> statement-breakpoint
CREATE INDEX customer_links_invoice ON customer_link_tokens(org_id,invoice_id) WHERE invoice_id IS NOT NULL AND revoked_at IS NULL;
--> statement-breakpoint
ALTER POLICY customer_links_org ON customer_link_tokens WITH CHECK (
  org_id = app_private.org_context() AND (
    EXISTS (SELECT FROM jobs j WHERE j.id = target_id AND j.org_id = customer_link_tokens.org_id)
    OR EXISTS (SELECT FROM quotes q WHERE q.id = customer_link_tokens.quote_id AND q.org_id = customer_link_tokens.org_id)
    OR EXISTS (SELECT FROM invoices i WHERE i.id = customer_link_tokens.invoice_id AND i.org_id = customer_link_tokens.org_id)
  )
);
--> statement-breakpoint
GRANT CREATE ON SCHEMA app_private TO tm_core_lookup;
--> statement-breakpoint
CREATE FUNCTION app_private.resolve_document_link(digest text, kind text)
RETURNS TABLE(org_id uuid, target_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT l.org_id, coalesce(l.invoice_id,l.quote_id) FROM public.customer_link_tokens l
  WHERE kind IN ('pay','quote') AND l.purpose = kind AND l.token_hash = digest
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
-- Session and PaymentIntent IDs are distinct. Never use a session ID as evidence of a charge.
ALTER TABLE payment_attempts ADD COLUMN checkout_session_id text UNIQUE;
