-- Run manually if DB_SYNC is not enabled
ALTER TABLE employees ADD COLUMN IF NOT EXISTS country_code VARCHAR(10);

-- Backfill country_code from existing combined phone values where possible
UPDATE employees
SET country_code = '+1',
    phone = regexp_replace(substring(phone from 3), '[^0-9]', '', 'g')
WHERE country_code IS NULL AND phone LIKE '+1%';

UPDATE employees
SET country_code = '+91',
    phone = regexp_replace(substring(phone from 4), '[^0-9]', '', 'g')
WHERE country_code IS NULL AND phone LIKE '+91%';

UPDATE employees
SET country_code = '+1'
WHERE country_code IS NULL;

-- Replace unique index on (phone, shelterId) with (phone, country_code, shelterId)
DROP INDEX IF EXISTS "IDX_employees_phone_shelterId";
DROP INDEX IF EXISTS "IDX_employees_phone_country_code_shelterId";
CREATE UNIQUE INDEX IF NOT EXISTS "IDX_employees_phone_country_code_shelterId"
  ON employees (phone, country_code, "shelterId");
