-- Run manually if DB_SYNC is not enabled

ALTER TABLE api_sync_logs
  ADD COLUMN IF NOT EXISTS company_id VARCHAR;

CREATE INDEX IF NOT EXISTS idx_api_sync_logs_company_id
  ON api_sync_logs (company_id);
