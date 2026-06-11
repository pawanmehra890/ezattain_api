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
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_night_roster_employee_selections_company_id ON night_roster_employee_selections(company_id);
CREATE INDEX IF NOT EXISTS idx_night_roster_employee_selections_shelter_id ON night_roster_employee_selections(shelter_id);
CREATE INDEX IF NOT EXISTS idx_night_roster_employee_selections_employee_id ON night_roster_employee_selections(employee_id);
