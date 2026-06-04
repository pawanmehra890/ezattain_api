-- Employee verification columns on auth_users (company Verify Employee wizard).
-- Run once as table owner. Safe to re-run.

ALTER TABLE auth_users
  ADD COLUMN IF NOT EXISTS is_phone_verified boolean NOT NULL DEFAULT false;

ALTER TABLE auth_users
  ADD COLUMN IF NOT EXISTS is_whatsapp_verified boolean NOT NULL DEFAULT false;

ALTER TABLE auth_users
  ADD COLUMN IF NOT EXISTS whatsapp_number varchar;

ALTER TABLE auth_users
  ADD COLUMN IF NOT EXISTS whatsapp_country_code varchar DEFAULT '+1';

ALTER TABLE auth_users
  ADD COLUMN IF NOT EXISTS is_email_verified boolean NOT NULL DEFAULT false;

ALTER TABLE auth_users
  ADD COLUMN IF NOT EXISTS email_verification_token varchar(255);

ALTER TABLE auth_users
  ADD COLUMN IF NOT EXISTS email_verification_expires_at timestamptz;
