-- Add billing interval, client count, and calculated price columns to plan_subscriptions.
-- Run manually if DB_SYNC is not enabled.
-- Must be run as the table owner (typically postgres).

ALTER TABLE plan_subscriptions
  ADD COLUMN IF NOT EXISTS "billingInterval" VARCHAR NOT NULL DEFAULT 'monthly';

ALTER TABLE plan_subscriptions
  ADD COLUMN IF NOT EXISTS "clientCount" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE plan_subscriptions
  ADD COLUMN IF NOT EXISTS "unitPrice" DECIMAL(10, 2) NOT NULL DEFAULT 0;

ALTER TABLE plan_subscriptions
  ADD COLUMN IF NOT EXISTS "totalAmount" DECIMAL(10, 2) NOT NULL DEFAULT 0;
