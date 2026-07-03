-- Speed up GET /attendance list queries.
-- Run as a superuser / table owner (e.g. postgres), not the app user, if you see "must be owner of table".
-- Example: psql -U postgres -d ezattain -f scripts/add-attendance-list-indexes.sql
CREATE INDEX IF NOT EXISTS idx_attendance_shelter_arrive_str ON attendance ("shelterId", "arriveTimeStr" DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_shelter_arrive_time ON attendance ("shelterId", "arriveTime" DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_company_id ON attendance (company_id);
