-- Run manually if DB_SYNC is not enabled
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS has_plan BOOLEAN NOT NULL DEFAULT false;
