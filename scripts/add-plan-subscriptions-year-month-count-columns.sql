-- Add yearCount and monthCount columns to plan_subscriptions.
-- These store the exact number of years or months paid for during subscription.
-- Run manually if DB_SYNC is not enabled.

ALTER TABLE plan_subscriptions
  ADD COLUMN IF NOT EXISTS "yearCount" INTEGER DEFAULT NULL;

ALTER TABLE plan_subscriptions
  ADD COLUMN IF NOT EXISTS "monthCount" INTEGER DEFAULT NULL;
