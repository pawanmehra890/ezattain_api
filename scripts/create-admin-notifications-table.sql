CREATE TABLE IF NOT EXISTS admin_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(50) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  company_id UUID,
  company_name VARCHAR(255),
  shelter_id UUID,
  shelter_name VARCHAR(255),
  reference_id VARCHAR(255),
  metadata JSONB DEFAULT '{}',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_created_at
  ON admin_notifications (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_is_read
  ON admin_notifications (is_read);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_type
  ON admin_notifications (type);
