-- Shelter code is null until admin sets token + customerId.
-- Codes are then auto-assigned per company: 101, 102, 103, …

ALTER TABLE shelters ALTER COLUMN code DROP NOT NULL;

-- Drop legacy global unique constraint/index on code (TypeORM / manual names)
ALTER TABLE shelters DROP CONSTRAINT IF EXISTS "UQ_shelters_code";
ALTER TABLE shelters DROP CONSTRAINT IF EXISTS "UQ_8c8c8c8c8c8c8c8c8c8c8c8c8c8c8c8c";
DROP INDEX IF EXISTS "IDX_shelters_code";
DROP INDEX IF EXISTS "UQ_shelters_code";
DROP INDEX IF EXISTS "IDX_ac72a8c110df06d87fa197d0c6";
DROP INDEX IF EXISTS "UQ_ac72a8c110df06d87fa197d0c69";

CREATE UNIQUE INDEX IF NOT EXISTS idx_shelters_company_code
  ON shelters (company_id, code)
  WHERE code IS NOT NULL;
