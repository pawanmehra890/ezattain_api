-- Run manually if DB_SYNC is not enabled.
-- Creates night roster tables with current schema (replaces old snapshots/night_rosters flow).

CREATE TABLE IF NOT EXISTS night_roster_daily_rosters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  shelter_id uuid,
  roster_date timestamptz NOT NULL DEFAULT now(),
  data jsonb NOT NULL,
  created_by uuid,
  file_url text,
  file_name varchar(255),
  is_uploaded boolean NOT NULL DEFAULT false,
  staff_name varchar(255),
  supervisor_name varchar(255),
  uploaded_by uuid,
  uploaded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_night_roster_daily_rosters_company_id
  ON night_roster_daily_rosters (company_id);
CREATE INDEX IF NOT EXISTS idx_night_roster_daily_rosters_shelter_id
  ON night_roster_daily_rosters (shelter_id);
CREATE INDEX IF NOT EXISTS idx_night_roster_daily_rosters_roster_date
  ON night_roster_daily_rosters (roster_date);

CREATE TABLE IF NOT EXISTS night_roster_employee_selections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  shelter_id uuid,
  employee_id uuid NOT NULL,
  employee_name text,
  facility_name text,
  selected_by uuid,
  selected_by_name text,
  selected_at timestamptz NOT NULL DEFAULT now(),
  confirmed boolean NOT NULL DEFAULT false,
  confirmed_by uuid,
  confirmed_by_name text,
  confirmed_at timestamptz,
  payload jsonb,
  file_url text,
  file_name varchar(255),
  is_uploaded boolean NOT NULL DEFAULT false,
  staff_name varchar(255),
  supervisor_name varchar(255),
  uploaded_by uuid,
  uploaded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_night_roster_employee_selections_company_id
  ON night_roster_employee_selections (company_id);
CREATE INDEX IF NOT EXISTS idx_night_roster_employee_selections_shelter_id
  ON night_roster_employee_selections (shelter_id);
CREATE INDEX IF NOT EXISTS idx_night_roster_employee_selections_employee_id
  ON night_roster_employee_selections (employee_id);
