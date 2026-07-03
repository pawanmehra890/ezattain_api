-- Run manually if DB_SYNC is not enabled
-- Migrate existing staff facility links from auth_users.shelterId into employee_facilities
INSERT INTO employee_facilities (employe_id, facility_id)
SELECT u.id, u."shelterId"::uuid
FROM auth_users u
WHERE u.role = 'staff'
  AND u."shelterId" IS NOT NULL
  AND u."shelterId" <> ''
  AND NOT EXISTS (
    SELECT 1 FROM employee_facilities ef
    WHERE ef.employe_id = u.id AND ef.facility_id = u."shelterId"::uuid
  );

ALTER TABLE auth_users DROP COLUMN IF EXISTS company_id;
ALTER TABLE auth_users DROP COLUMN IF EXISTS "shelterId";
