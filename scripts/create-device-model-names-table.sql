-- Run manually if DB_SYNC is not enabled
CREATE TABLE IF NOT EXISTS device_model_names (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR NOT NULL UNIQUE,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO device_model_names (name, "sortOrder")
VALUES
  ('EZ08T', 1),
  ('ZKTeco F22', 2),
  ('ZKTeco MA300', 3),
  ('ZKTeco K40', 4),
  ('ZKTeco iFace950', 5),
  ('SpeedFace V5L', 6),
  ('UFace800', 7),
  ('ZKTeco ProFace X', 8),
  ('ZKTeco G3', 9),
  ('ZKTeco MB360', 10)
ON CONFLICT (name) DO NOTHING;
