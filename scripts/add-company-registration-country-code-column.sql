-- Run manually if DB_SYNC is not enabled
ALTER TABLE company_registration_requests ADD COLUMN IF NOT EXISTS country_code VARCHAR(10);

UPDATE company_registration_requests
SET country_code = '+1',
    "mobileNumber" = regexp_replace(substring("mobileNumber" from 3), '[^0-9]', '', 'g')
WHERE country_code IS NULL AND "mobileNumber" LIKE '+1%';

UPDATE company_registration_requests
SET country_code = '+91',
    "mobileNumber" = regexp_replace(substring("mobileNumber" from 4), '[^0-9]', '', 'g')
WHERE country_code IS NULL AND "mobileNumber" LIKE '+91%';

UPDATE company_registration_requests
SET country_code = '+1'
WHERE country_code IS NULL;
