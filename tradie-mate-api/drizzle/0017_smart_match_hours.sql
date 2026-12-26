-- ADR-0082. No opt-in for existing accounts. Only the owner editor may return this value.
ALTER TABLE "tradies" ADD COLUMN IF NOT EXISTS "match_hours" jsonb;
