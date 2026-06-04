-- Create night_rosters table
CREATE TABLE IF NOT EXISTS night_rosters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL,
  shelter_id UUID,
  file_url TEXT NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  uploaded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_night_rosters_company_id
  ON night_rosters (company_id);

CREATE INDEX IF NOT EXISTS idx_night_rosters_shelter_id
  ON night_rosters (shelter_id);
