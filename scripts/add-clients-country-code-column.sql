-- Run manually if DB_SYNC is not enabled
-- Adds country_code to staff_users (clients page) and clients tables

ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS country_code VARCHAR(10);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS country_code VARCHAR(10);

-- Backfill staff_users country_code from existing combined phone values where possible
UPDATE staff_users
SET country_code = '+1',
    phone = regexp_replace(substring(phone from 3), '[^0-9]', '', 'g')
WHERE country_code IS NULL AND phone LIKE '+1%';

UPDATE staff_users
SET country_code = '+91',
    phone = regexp_replace(substring(phone from 4), '[^0-9]', '', 'g')
WHERE country_code IS NULL AND phone LIKE '+91%';

UPDATE staff_users
SET country_code = '+1'
WHERE country_code IS NULL;

-- Backfill clients country_code from existing combined phone values where possible
UPDATE clients
SET country_code = '+1',
    phone = regexp_replace(substring(phone from 3), '[^0-9]', '', 'g')
WHERE country_code IS NULL AND phone LIKE '+1%';

UPDATE clients
SET country_code = '+91',
    phone = regexp_replace(substring(phone from 4), '[^0-9]', '', 'g')
WHERE country_code IS NULL AND phone LIKE '+91%';

UPDATE clients
SET country_code = '+1'
WHERE country_code IS NULL;

-- Replace unique index on (phone, shelterId) with (phone, country_code, shelterId)
DROP INDEX IF EXISTS "IDX_staff_users_phone_shelterId";
DROP INDEX IF EXISTS "IDX_staff_users_phone_country_code_shelterId";
CREATE UNIQUE INDEX IF NOT EXISTS "IDX_staff_users_phone_country_code_shelterId"
  ON staff_users (phone, country_code, "shelterId");

DROP INDEX IF EXISTS "IDX_clients_phone_shelterId";
DROP INDEX IF EXISTS "IDX_clients_phone_country_code_shelterId";
CREATE UNIQUE INDEX IF NOT EXISTS "IDX_clients_phone_country_code_shelterId"
  ON clients (phone, country_code, "shelterId");
