-- ADR-0147. Keep private reports out of general job and partner responses.
CREATE TABLE job_completion_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  job_id uuid NOT NULL,
  recorded_by_profile_id uuid NOT NULL,
  summary text,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_completion_proofs_job_key UNIQUE (org_id, job_id),
  CONSTRAINT job_completion_proofs_media_key UNIQUE (org_id, job_id, id),
  CONSTRAINT job_completion_proofs_job_fk FOREIGN KEY (org_id, job_id)
    REFERENCES jobs(org_id, id) ON DELETE CASCADE,
  CONSTRAINT job_completion_proofs_profile_fk FOREIGN KEY (org_id, recorded_by_profile_id)
    REFERENCES profiles(org_id, id),
  CONSTRAINT job_completion_proofs_summary_check CHECK (char_length(summary) <= 2000 AND btrim(summary) <> '')
);
--> statement-breakpoint
ALTER TABLE job_completion_proofs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE job_completion_proofs FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY migration_access ON job_completion_proofs TO CURRENT_USER
  USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY tenant_access ON job_completion_proofs TO tm_core_runtime
  USING (org_id = app_private.org_context()) WITH CHECK (org_id = app_private.org_context());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON job_completion_proofs TO tm_core_runtime;
--> statement-breakpoint
-- Legacy media stay independent. Proof references must match both the job and its organisation.
ALTER TABLE job_media
  ADD COLUMN completion_proof_id uuid,
  ADD CONSTRAINT job_media_completion_proof_fk FOREIGN KEY (org_id, job_id, completion_proof_id)
    REFERENCES job_completion_proofs(org_id, job_id, id) ON DELETE CASCADE,
  ADD CONSTRAINT job_media_completion_private CHECK (
    completion_proof_id IS NULL OR (NOT show_on_site AND kind IN ('before', 'after'))
  );
--> statement-breakpoint
CREATE UNIQUE INDEX job_media_completion_file_key ON job_media(completion_proof_id, file_key)
  WHERE completion_proof_id IS NOT NULL;
--> statement-breakpoint
-- The existing permissive tenant policy grants workers access to regular job media.
CREATE POLICY job_media_worker_scope ON job_media AS RESTRICTIVE TO tm_core_worker
  USING (completion_proof_id IS NULL) WITH CHECK (completion_proof_id IS NULL);
--> statement-breakpoint
-- Linked rows are inserted with the proof and removed only by cascade.
CREATE POLICY job_media_keep_proof ON job_media AS RESTRICTIVE FOR UPDATE TO tm_core_runtime
  USING (completion_proof_id IS NULL) WITH CHECK (completion_proof_id IS NULL);
--> statement-breakpoint
CREATE POLICY job_media_keep_proof_files ON job_media AS RESTRICTIVE FOR DELETE TO tm_core_runtime
  USING (completion_proof_id IS NULL);
