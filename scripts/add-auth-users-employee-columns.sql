-- Run manually if DB_SYNC is not enabled
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS department VARCHAR(255) NULL;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS sex INT NULL;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active';

CREATE INDEX IF NOT EXISTS idx_auth_users_staff_shelter
  ON auth_users (shelter_id)
  WHERE role = 'staff' AND is_deleted = false;
