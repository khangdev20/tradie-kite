-- ADR-0121. Existing entries have no reliable category, job_id and receipt_file already exist.
ALTER TABLE expenses ADD COLUMN category text NOT NULL DEFAULT 'OTHER'
  CONSTRAINT expenses_category_check CHECK (category IN (
    'MATERIALS', 'TOOLS', 'VEHICLE', 'SUBCONTRACTORS', 'INSURANCE', 'OFFICE', 'OTHER'
  ));
