-- Run manually against your database (DB_SYNC should stay false in production).
ALTER TABLE night_rosters
  ADD COLUMN IF NOT EXISTS staff_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS supervisor_name VARCHAR(255);
