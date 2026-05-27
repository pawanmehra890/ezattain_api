-- Run manually against your database (DB_SYNC should stay false in production).
ALTER TABLE staff_users
  ADD COLUMN IF NOT EXISTS is_email_verified boolean NOT NULL DEFAULT false;

ALTER TABLE staff_users
  ADD COLUMN IF NOT EXISTS email_verification_token varchar(255);

ALTER TABLE staff_users
  ADD COLUMN IF NOT EXISTS email_verification_expires_at timestamptz;
