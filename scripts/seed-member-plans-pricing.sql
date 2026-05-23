-- Seed member_plans with Starter / Professional / Enterprise pricing tiers.
-- Deletes existing subscriptions first (FK to member_plans), then replaces all plans.
-- Run manually if DB_SYNC is not enabled.

BEGIN;

DELETE FROM plan_subscriptions;
DELETE FROM member_plans;

INSERT INTO member_plans (
  id,
  name,
  description,
  price,
  "billingInterval",
  "isPopular",
  "isActive",
  "isDeleted",
  features,
  "createdAt",
  "updatedAt"
) VALUES
(
  'a1111111-1111-4111-8111-111111111101',
  'Starter',
  'Perfect for small shelters getting started',
  49.00,
  'monthly',
  false,
  true,
  false,
  '[
    {"label": "Up to 50 beds", "included": true},
    {"label": "Basic client tracking", "included": true},
    {"label": "Check-in/Check-out", "included": true},
    {"label": "Email support", "included": true},
    {"label": "Basic reports", "included": true}
  ]'::jsonb,
  NOW(),
  NOW()
),
(
  'a1111111-1111-4111-8111-111111111102',
  'Professional',
  'For growing shelters with advanced needs',
  99.00,
  'monthly',
  true,
  true,
  false,
  '[
    {"label": "Up to 200 beds", "included": true},
    {"label": "Advanced client management", "included": true},
    {"label": "Meal planning & tracking", "included": true},
    {"label": "Work order management", "included": true},
    {"label": "Priority support", "included": true},
    {"label": "Advanced analytics", "included": true},
    {"label": "Custom reports", "included": true}
  ]'::jsonb,
  NOW(),
  NOW()
),
(
  'a1111111-1111-4111-8111-111111111103',
  'Enterprise',
  'For large organizations with multiple locations',
  0.00,
  'monthly',
  false,
  true,
  false,
  '[
    {"label": "Unlimited beds", "included": true},
    {"label": "Multi-location support", "included": true},
    {"label": "API access", "included": true},
    {"label": "Dedicated account manager", "included": true},
    {"label": "24/7 phone support", "included": true},
    {"label": "Custom integrations", "included": true},
    {"label": "On-site training", "included": true},
    {"label": "SLA guarantee", "included": true}
  ]'::jsonb,
  NOW(),
  NOW()
);

COMMIT;
