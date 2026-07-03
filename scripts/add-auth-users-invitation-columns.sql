-- Run manually if DB_SYNC is not enabled
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS parent_id UUID NULL;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS invitation_status VARCHAR(20) NULL;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS invitation_token VARCHAR(255) NULL;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS mobile_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS country VARCHAR(100) NULL;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS state VARCHAR(100) NULL;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS city VARCHAR(100) NULL;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS address TEXT NULL;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS zipcode VARCHAR(20) NULL;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS rejection_reason TEXT NULL;
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_users_invitation_token
  ON auth_users (invitation_token)
  WHERE invitation_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_auth_users_parent_id
  ON auth_users (parent_id)
  WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_auth_users_invitation_status
  ON auth_users (invitation_status)
  WHERE invitation_status IS NOT NULL;
