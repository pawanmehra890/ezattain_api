-- Run manually if DB_SYNC is not enabled
CREATE TABLE IF NOT EXISTS device_delete_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  series VARCHAR NOT NULL,
  type INTEGER NOT NULL,
  name VARCHAR NOT NULL,
  "departmentIds" JSONB NOT NULL DEFAULT '[]',
  modelname VARCHAR,
  "customerId" INTEGER,
  location VARCHAR,
  "machineType" VARCHAR,
  "machineFor" VARCHAR,
  "shelterId" VARCHAR NOT NULL,
  company_id VARCHAR,
  deleted_by VARCHAR NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
