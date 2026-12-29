-- ADR-0097. Only new deletion requests opt into the retry sweep.
ALTER TABLE tradies ADD COLUMN document_cleanup_due_at timestamptz;
--> statement-breakpoint
CREATE INDEX tradies_document_cleanup_due ON tradies(document_cleanup_due_at)
  WHERE document_cleanup_due_at IS NOT NULL;
