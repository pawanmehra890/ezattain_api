-- delete_request flag on active devices (0 = normal, 1 = pending admin delete)
ALTER TABLE devices
  ADD COLUMN IF NOT EXISTS delete_request SMALLINT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_devices_delete_request ON devices (delete_request);

-- device_delete_logs is the archive table (see create-device-delete-logs-table.sql)

-- Remove unused deleted_devices table if it was created previously
DROP TABLE IF EXISTS deleted_devices;

-- Migrate any legacy pending rows from device_delete_requests (if table exists)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'device_delete_requests') THEN
    UPDATE devices d
    SET delete_request = 1
    FROM device_delete_requests r
    WHERE r.series = d.series AND r.status = 'pending';
  END IF;
END $$;
