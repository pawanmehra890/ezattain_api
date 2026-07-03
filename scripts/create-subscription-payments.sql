-- Add payment columns to plan_subscriptions
ALTER TABLE plan_subscriptions ADD COLUMN IF NOT EXISTS "paymentStatus" varchar(20) DEFAULT 'unpaid';
ALTER TABLE plan_subscriptions ADD COLUMN IF NOT EXISTS "paidAmount" decimal(10, 2) DEFAULT 0;

-- Create subscription_payments table
CREATE TABLE IF NOT EXISTS subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "subscriptionId" uuid NOT NULL REFERENCES plan_subscriptions(id) ON DELETE CASCADE,
  amount decimal(10, 2) NOT NULL,
  "paymentMode" varchar(50) NOT NULL DEFAULT 'cash',
  "paymentDate" timestamp NOT NULL DEFAULT now(),
  notes text,
  "createdAt" timestamp NOT NULL DEFAULT now()
);

-- Index on subscriptionId for performance
CREATE INDEX IF NOT EXISTS idx_sub_payments_subscription ON subscription_payments("subscriptionId");
