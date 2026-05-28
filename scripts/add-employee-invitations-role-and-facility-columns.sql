-- Run manually if DB_SYNC is not enabled
ALTER TABLE employee_invitations ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'staff';
ALTER TABLE employee_invitations ADD COLUMN IF NOT EXISTS facility_id UUID;
