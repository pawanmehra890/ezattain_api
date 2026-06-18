-- Add monthly and yearly price columns to member_plans.
-- Run manually if DB_SYNC is not enabled.
-- Must be run as the table owner (typically postgres), e.g.:
--   psql -h localhost -U postgres -d ezattain -f scripts/add-member-plans-monthly-yearly-price-columns.sql

ALTER TABLE member_plans
  ADD COLUMN IF NOT EXISTS "monthlyPrice" DECIMAL(10, 2) NOT NULL DEFAULT 0;

ALTER TABLE member_plans
  ADD COLUMN IF NOT EXISTS "yearlyPrice" DECIMAL(10, 2) NOT NULL DEFAULT 0;

UPDATE member_plans
SET "monthlyPrice" = price
WHERE "monthlyPrice" = 0 AND price > 0;

UPDATE member_plans
SET "yearlyPrice" = ROUND(price * 12, 2)
WHERE "yearlyPrice" = 0 AND price > 0;
