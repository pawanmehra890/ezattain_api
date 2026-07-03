-- Run manually against your database (DB_SYNC should stay false in production).

-- 1. Rename table night_roster_snapshots to night_roster_daily_rosters
ALTER TABLE night_roster_snapshots RENAME TO night_roster_daily_rosters;

-- 2. Rename column snapshot_at to roster_date in the daily rosters table
ALTER TABLE night_roster_daily_rosters RENAME COLUMN snapshot_at TO roster_date;

-- 3. Rename column snapshot_id in client checks to daily_roster_id
ALTER TABLE night_roster_client_checks RENAME COLUMN snapshot_id TO daily_roster_id;

-- 4. Rename unique constraint on night_roster_client_checks
ALTER TABLE night_roster_client_checks RENAME CONSTRAINT uq_night_roster_client_checks_snapshot_enroll TO uq_night_roster_client_checks_roster_enroll;

-- 5. Rename indexes to align with the new names
ALTER INDEX idx_night_roster_client_checks_snapshot_id RENAME TO idx_night_roster_client_checks_daily_roster_id;
ALTER INDEX idx_night_roster_snapshots_company_id RENAME TO idx_night_roster_daily_rosters_company_id;
ALTER INDEX idx_night_roster_snapshots_shelter_id RENAME TO idx_night_roster_daily_rosters_shelter_id;
ALTER INDEX idx_night_roster_snapshots_snapshot_at RENAME TO idx_night_roster_daily_rosters_roster_date;
