-- Run manually if DB_SYNC is not enabled
CREATE TABLE IF NOT EXISTS sync_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "syncType" VARCHAR NOT NULL UNIQUE,
  "lastSyncTime" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
