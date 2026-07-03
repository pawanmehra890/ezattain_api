-- Run manually if DB_SYNC is not enabled

ALTER TABLE plan_subscriptions
  ADD COLUMN IF NOT EXISTS company_id VARCHAR;

ALTER TABLE plan_subscriptions
  ALTER COLUMN "shelterId" DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_plan_subscriptions_company_id
  ON plan_subscriptions (company_id);
