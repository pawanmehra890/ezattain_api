-- Enforce email / phone / CARES ID uniqueness only among active clients.
-- Inactive clients may reuse values when adding a new client.

DROP INDEX IF EXISTS "IDX_e163e2ff028ad096e8d8ea5332";
DROP INDEX IF EXISTS "IDX_4503dd0f10829d1b02b233c2f9";
DROP INDEX IF EXISTS "IDX_c05aef28544b22ac53e87fc16f";

CREATE UNIQUE INDEX IF NOT EXISTS "IDX_staff_users_email_shelter_active"
  ON staff_users (email, "shelterId")
  WHERE is_active = true
    AND email IS NOT NULL
    AND TRIM(email) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS "IDX_staff_users_phone_country_shelter_active"
  ON staff_users (phone, country_code, "shelterId")
  WHERE is_active = true
    AND phone IS NOT NULL
    AND TRIM(phone) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS "IDX_staff_users_iccard_active"
  ON staff_users ("icCard")
  WHERE is_active = true
    AND "icCard" IS NOT NULL
    AND TRIM("icCard") <> '';
