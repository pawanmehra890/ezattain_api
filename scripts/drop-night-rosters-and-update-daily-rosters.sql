-- Run manually against your database (DB_SYNC should stay false in production).

-- 1. Drop the old night_rosters table
DROP TABLE IF EXISTS night_rosters;

-- 2. Add PDF upload columns directly to the daily rosters table
ALTER TABLE night_roster_daily_rosters
  ADD COLUMN IF NOT EXISTS file_url TEXT,
  ADD COLUMN IF NOT EXISTS file_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS is_uploaded BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS staff_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS supervisor_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS uploaded_by UUID,
  ADD COLUMN IF NOT EXISTS uploaded_at TIMESTAMPTZ;
