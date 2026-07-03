-- Run manually against your database (DB_SYNC should stay false in production).

-- Add PDF upload columns directly to the employee selections table
ALTER TABLE night_roster_employee_selections
  ADD COLUMN IF NOT EXISTS file_url TEXT,
  ADD COLUMN IF NOT EXISTS file_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS is_uploaded BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS staff_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS supervisor_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS uploaded_by UUID,
  ADD COLUMN IF NOT EXISTS uploaded_at TIMESTAMPTZ;
