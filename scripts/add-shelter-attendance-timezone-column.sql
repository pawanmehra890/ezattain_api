-- Run manually against your database (DB_SYNC should stay false in production).

ALTER TABLE shelters
  ADD COLUMN IF NOT EXISTS attendance_timezone varchar(64) DEFAULT 'America/New_York';
