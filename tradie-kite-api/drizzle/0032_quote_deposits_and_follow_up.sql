ALTER TABLE quotes
  ADD COLUMN deposit_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN deposit_percent_bps integer,
  ADD COLUMN auto_nudge_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN auto_nudge_profile_id uuid,
  ADD CONSTRAINT quotes_deposit_check CHECK (deposit_cents BETWEEN 0 AND total_cents AND
      (deposit_percent_bps IS NULL OR deposit_percent_bps BETWEEN 1 AND 10000)),
  ADD CONSTRAINT quotes_auto_nudge_check CHECK (NOT auto_nudge_enabled OR auto_nudge_profile_id IS NOT NULL),
  ADD CONSTRAINT quotes_auto_nudge_profile_fk FOREIGN KEY (org_id, auto_nudge_profile_id) REFERENCES profiles(org_id, id);
