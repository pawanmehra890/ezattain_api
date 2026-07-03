-- Run manually if DB_SYNC is not enabled
-- Adds country_code columns for profile phone fields

ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS country_code VARCHAR(10);
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS country_code VARCHAR(10);
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS mobile_country_code VARCHAR(10);
ALTER TABLE employees ADD COLUMN IF NOT EXISTS mobile_country_code VARCHAR(10);

-- Backfill auth_users mobile numbers
UPDATE auth_users
SET country_code = '+1',
    "mobileNumber" = regexp_replace(substring("mobileNumber" from 3), '[^0-9]', '', 'g')
WHERE country_code IS NULL AND "mobileNumber" LIKE '+1%';

UPDATE auth_users
SET country_code = '+1'
WHERE country_code IS NULL;

-- Backfill shelters facility phone
UPDATE shelters
SET country_code = '+1',
    phone = regexp_replace(substring(phone from 3), '[^0-9]', '', 'g')
WHERE country_code IS NULL AND phone LIKE '+1%';

UPDATE shelters
SET country_code = '+1'
WHERE country_code IS NULL;

-- Backfill shelters mobile
UPDATE shelters
SET mobile_country_code = '+1',
    "mobileNumber" = regexp_replace(substring("mobileNumber" from 3), '[^0-9]', '', 'g')
WHERE mobile_country_code IS NULL AND "mobileNumber" LIKE '+1%';

UPDATE shelters
SET mobile_country_code = '+1'
WHERE mobile_country_code IS NULL AND "mobileNumber" IS NOT NULL;

-- Backfill employees mobile (work phone country_code already on employees)
UPDATE employees
SET mobile_country_code = '+1',
    "mobileNumber" = regexp_replace(substring("mobileNumber" from 3), '[^0-9]', '', 'g')
WHERE mobile_country_code IS NULL AND "mobileNumber" LIKE '+1%';

UPDATE employees
SET mobile_country_code = '+1'
WHERE mobile_country_code IS NULL AND "mobileNumber" IS NOT NULL;
