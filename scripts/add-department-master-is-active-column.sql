-- Run manually if DB_SYNC is not enabled
ALTER TABLE department_master ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT TRUE;
