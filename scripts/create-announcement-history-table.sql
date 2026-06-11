-- Run manually if DB_SYNC is not enabled

CREATE TABLE IF NOT EXISTS announcement_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  recipients_type VARCHAR(20) NOT NULL,
  recipient_name VARCHAR(255),
  email VARCHAR(255),
  phone_number VARCHAR(50),
  whatsapp_number VARCHAR(50),
  sent_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_announcement_history_announcement_id
  ON announcement_history(announcement_id);

CREATE INDEX IF NOT EXISTS idx_announcement_history_created_at
  ON announcement_history(created_at DESC);
