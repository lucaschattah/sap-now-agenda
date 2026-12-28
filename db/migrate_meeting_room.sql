-- Migration: add meeting_room fields to appointments
-- Safe to run multiple times (IF NOT EXISTS)

ALTER TABLE appointments
    ADD COLUMN IF NOT EXISTS meeting_type        VARCHAR(20),   -- 'meeting_room' marker
    ADD COLUMN IF NOT EXISTS responsible         VARCHAR(100),
    ADD COLUMN IF NOT EXISTS company             VARCHAR(100),
    ADD COLUMN IF NOT EXISTS client_participants TEXT,          -- JSON array [{name,email}]
    ADD COLUMN IF NOT EXISTS sap_participants    TEXT,          -- JSON array of names
    ADD COLUMN IF NOT EXISTS acceleration_type   VARCHAR(30),   -- 'acceleration' | 'demand_gen'
    ADD COLUMN IF NOT EXISTS opp_id              VARCHAR(100),
    ADD COLUMN IF NOT EXISTS description         TEXT;

CREATE INDEX IF NOT EXISTS idx_appointments_day_time
    ON appointments (day, start_time, end_time);
