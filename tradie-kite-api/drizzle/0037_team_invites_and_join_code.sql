-- ADR-0175: Team invitations metadata (role, display_name, revoked_at) and
-- 24-hour 6-character organisation join codes (hashed at rest).
ALTER TABLE organisations
  ADD COLUMN IF NOT EXISTS join_code_hash text,
  ADD COLUMN IF NOT EXISTS join_code_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS join_code_version integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE group_invitations
  ADD COLUMN IF NOT EXISTS display_name text,
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'tradie',
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'group_invitations_role_check'
  ) THEN
    ALTER TABLE group_invitations
      ADD CONSTRAINT group_invitations_role_check
      CHECK (role IN ('manager', 'tradie'));
  END IF;
END $$;
