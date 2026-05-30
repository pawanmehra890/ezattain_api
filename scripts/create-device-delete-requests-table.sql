-- Pending device deletion requests (submitted by shelter/company users for admin review)
CREATE TABLE IF NOT EXISTS device_delete_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  series VARCHAR NOT NULL,
  name VARCHAR NOT NULL,
  type INTEGER NOT NULL,
  modelname VARCHAR,
  location VARCHAR,
  "machineType" VARCHAR,
  "customerId" INTEGER,
  "shelterId" VARCHAR NOT NULL,
  company_id VARCHAR,
  requested_by VARCHAR NOT NULL,
  status VARCHAR NOT NULL DEFAULT 'pending',
  resolved_by VARCHAR,
  resolved_at TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_device_delete_requests_status
  ON device_delete_requests (status);

CREATE INDEX IF NOT EXISTS idx_device_delete_requests_series
  ON device_delete_requests (series);
