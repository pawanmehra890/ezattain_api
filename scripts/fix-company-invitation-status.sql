-- Fix existing company accounts blocked by invitation_status default ('active')
UPDATE auth_users
SET invitation_status = 'verified'
WHERE role = 'company'
  AND (invitation_status IS NULL OR invitation_status NOT IN ('verified'));
