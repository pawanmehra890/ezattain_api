CREATE TABLE IF NOT EXISTS night_roster_client_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  shelter_id uuid NOT NULL,
  snapshot_id uuid NOT NULL,
  enroll_id integer NOT NULL,
  client_name text,
  checked boolean NOT NULL DEFAULT false,
  status text NOT NULL,
  checked_by uuid,
  checked_by_name text,
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_night_roster_client_checks_snapshot_enroll UNIQUE (snapshot_id, enroll_id)
);

CREATE INDEX IF NOT EXISTS idx_night_roster_client_checks_company_id ON night_roster_client_checks(company_id);
CREATE INDEX IF NOT EXISTS idx_night_roster_client_checks_shelter_id ON night_roster_client_checks(shelter_id);
CREATE INDEX IF NOT EXISTS idx_night_roster_client_checks_snapshot_id ON night_roster_client_checks(snapshot_id);
