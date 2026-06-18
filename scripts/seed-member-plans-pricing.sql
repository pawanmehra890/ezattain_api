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
  "monthlyPrice",
  "yearlyPrice",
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
  49.00,
  490.00,
  'monthly',
  false,
  true,
  false,
  '[
    {"label": "Facilities", "value": "1", "included": true},
    {"label": "Devices", "value": "5", "included": true},
    {"label": "Clients", "value": "50", "included": true},
    {"label": "Rooms", "value": "10", "included": true},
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
  99.00,
  990.00,
  'monthly',
  true,
  true,
  false,
  '[
    {"label": "Facilities", "value": "5", "included": true},
    {"label": "Devices", "value": "20", "included": true},
    {"label": "Clients", "value": "200", "included": true},
    {"label": "Rooms", "value": "50", "included": true},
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
  0.00,
  0.00,
  'monthly',
  false,
  true,
  false,
  '[
    {"label": "Facilities", "value": "Unlimited", "included": true},
    {"label": "Devices", "value": "Unlimited", "included": true},
    {"label": "Clients", "value": "Unlimited", "included": true},
    {"label": "Rooms", "value": "Unlimited", "included": true},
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
