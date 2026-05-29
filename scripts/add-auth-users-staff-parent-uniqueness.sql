-- Enforce unique employee email and phone per company (parent_id) at DB level
-- Run manually if DB_SYNC is false

CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_users_staff_parent_email
ON auth_users (parent_id, LOWER(email))
WHERE role = 'staff'
  AND is_deleted = false
  AND parent_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_users_staff_parent_phone
ON auth_users (parent_id, REGEXP_REPLACE("mobileNumber", '[^0-9]', '', 'g'))
WHERE role = 'staff'
  AND is_deleted = false
  AND parent_id IS NOT NULL
  AND "mobileNumber" IS NOT NULL
  AND REGEXP_REPLACE("mobileNumber", '[^0-9]', '', 'g') <> '';
