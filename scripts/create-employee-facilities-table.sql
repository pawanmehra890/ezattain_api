-- Create employee_facilities table
CREATE TABLE IF NOT EXISTS employee_facilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employe_id UUID NOT NULL,
  facility_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Unique index to prevent duplicate employee-facility mappings
CREATE UNIQUE INDEX IF NOT EXISTS idx_employee_facilities_emp_facility 
  ON employee_facilities (employe_id, facility_id);

-- Indexes for performance on individual columns
CREATE INDEX IF NOT EXISTS idx_employee_facilities_employe_id 
  ON employee_facilities (employe_id);

CREATE INDEX IF NOT EXISTS idx_employee_facilities_facility_id 
  ON employee_facilities (facility_id);

-- Add rejection_reason to employee_invitations if not exists
ALTER TABLE employee_invitations ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
