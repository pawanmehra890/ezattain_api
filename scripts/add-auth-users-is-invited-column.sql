-- Run manually if DB_SYNC is not enabled
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS is_invited BOOLEAN NOT NULL DEFAULT false;

-- Mark existing invitation-flow users (have invitation token or non-verified invitation status)
UPDATE auth_users
SET is_invited = true
WHERE role = 'staff'
  AND is_invited = false
  AND (
    invitation_token IS NOT NULL
    OR (invitation_status IS NOT NULL AND invitation_status NOT IN ('verified', 'active'))
  );

CREATE INDEX IF NOT EXISTS idx_auth_users_is_invited
  ON auth_users (is_invited)
  WHERE is_invited = true;
