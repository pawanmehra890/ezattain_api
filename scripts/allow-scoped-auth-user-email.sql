-- Allow same email on multiple auth_users rows with scoped uniqueness rules.
-- Run manually if DB_SYNC is false.

-- Drop global unique email constraints/indexes (keep primary key)
ALTER TABLE auth_users DROP CONSTRAINT IF EXISTS "UQ_13d8b49e55a8b06bee6bbc828fb";
DROP INDEX IF EXISTS "IDX_13d8b49e55a8b06bee6bbc828f";
DROP INDEX IF EXISTS "UQ_13d8b49e55a8b06bee6bbc828fb";

CREATE INDEX IF NOT EXISTS idx_auth_users_email_lower ON auth_users (LOWER(email));

-- Sub-admin: one email globally
CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_users_sub_admin_email
ON auth_users (LOWER(email))
WHERE role = 'admin'
  AND "customRole" = 'sub_admin'
  AND is_deleted = false;

-- Primary admin: one email globally (admin without sub_admin)
CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_users_super_admin_email
ON auth_users (LOWER(email))
WHERE role = 'admin'
  AND ("customRole" IS NULL OR "customRole" <> 'sub_admin')
  AND is_deleted = false;

-- Company account: one email globally
CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_users_company_email
ON auth_users (LOWER(email))
WHERE role = 'company'
  AND is_deleted = false;

-- Staff: one email per company (parent_id), max enforced in application layer
CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_users_staff_parent_email
ON auth_users (parent_id, LOWER(email))
WHERE role = 'staff'
  AND is_deleted = false
  AND parent_id IS NOT NULL;
