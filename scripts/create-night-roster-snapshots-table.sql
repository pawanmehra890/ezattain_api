CREATE TABLE IF NOT EXISTS night_roster_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  shelter_id uuid,
  snapshot_at timestamptz NOT NULL DEFAULT now(),
  data jsonb NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_night_roster_snapshots_company_id ON night_roster_snapshots(company_id);
CREATE INDEX IF NOT EXISTS idx_night_roster_snapshots_shelter_id ON night_roster_snapshots(shelter_id);
CREATE INDEX IF NOT EXISTS idx_night_roster_snapshots_snapshot_at ON night_roster_snapshots(snapshot_at);
