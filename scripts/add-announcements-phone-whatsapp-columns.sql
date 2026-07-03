-- Run manually if DB_SYNC is not enabled
-- Adds phone and WhatsApp recipient columns to announcements

ALTER TABLE announcements ADD COLUMN IF NOT EXISTS phones JSONB NOT NULL DEFAULT '[]';
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS whatsapp_numbers JSONB NOT NULL DEFAULT '[]';
