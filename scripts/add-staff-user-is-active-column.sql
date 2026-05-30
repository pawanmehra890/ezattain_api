-- Run manually against your database (DB_SYNC should stay false in production).
ALTER TABLE staff_users
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

UPDATE staff_users SET is_active = true WHERE is_active IS NULL;
