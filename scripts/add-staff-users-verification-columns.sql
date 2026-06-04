-- Add client verification status + WhatsApp number columns to staff_users.
-- Run once (DB_SYNC is disabled). Safe to re-run.

ALTER TABLE staff_users
  ADD COLUMN IF NOT EXISTS is_phone_verified boolean NOT NULL DEFAULT false;

ALTER TABLE staff_users
  ADD COLUMN IF NOT EXISTS is_whatsapp_verified boolean NOT NULL DEFAULT false;

ALTER TABLE staff_users
  ADD COLUMN IF NOT EXISTS whatsapp_number varchar;

ALTER TABLE staff_users
  ADD COLUMN IF NOT EXISTS whatsapp_country_code varchar DEFAULT '+1';
