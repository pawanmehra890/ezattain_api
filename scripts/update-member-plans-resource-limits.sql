-- Update member_plans features with resource limits for Facilities, Devices, Clients, and Rooms.
-- Run manually if DB_SYNC is not enabled.

UPDATE member_plans
SET features = '[
  {"label": "Facilities", "value": "1", "included": true},
  {"label": "Devices", "value": "5", "included": true},
  {"label": "Clients", "value": "50", "included": true},
  {"label": "Rooms", "value": "10", "included": true},
  {"label": "Basic client tracking", "included": true},
  {"label": "Check-in/Check-out", "included": true},
  {"label": "Email support", "included": true},
  {"label": "Basic reports", "included": true}
]'::jsonb,
"updatedAt" = NOW()
WHERE name = 'Starter';

UPDATE member_plans
SET features = '[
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
"updatedAt" = NOW()
WHERE name = 'Professional';

UPDATE member_plans
SET features = '[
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
"updatedAt" = NOW()
WHERE name = 'Enterprise';
