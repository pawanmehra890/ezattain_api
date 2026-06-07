-- Run manually if DB_SYNC is not enabled
CREATE TABLE IF NOT EXISTS department_names (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR NOT NULL UNIQUE,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO department_names (name, "sortOrder")
VALUES
  ('Staff', 1),
  ('Director', 2),
  ('Supervisor', 3),
  ('Client', 4),
  ('Administration', 5),
  ('Human Resources', 6),
  ('Finance', 7),
  ('Operations', 8),
  ('Security', 9),
  ('Maintenance', 10)
ON CONFLICT (name) DO NOTHING;
