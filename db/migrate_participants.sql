-- Safe to run multiple times (IF NOT EXISTS / DO blocks)

ALTER TABLE appointments
    ADD COLUMN IF NOT EXISTS group_id UUID DEFAULT gen_random_uuid();

ALTER TABLE appointments
    ALTER COLUMN person_id DROP NOT NULL;

CREATE TABLE IF NOT EXISTS appointment_persons (
    appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    person_id      INTEGER NOT NULL REFERENCES people(id)      ON DELETE CASCADE,
    PRIMARY KEY (appointment_id, person_id)
);

-- Backfill junction from existing person_id column (idempotent)
INSERT INTO appointment_persons (appointment_id, person_id)
SELECT id, person_id FROM appointments
WHERE person_id IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_appt_persons_person ON appointment_persons(person_id);
CREATE INDEX IF NOT EXISTS idx_appt_persons_appt   ON appointment_persons(appointment_id);

-- Also backfill MR extended fields if not present
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS meeting_type      VARCHAR(30);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS responsible       VARCHAR(255);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS company           VARCHAR(255);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS client_participants TEXT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS sap_participants   TEXT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS acceleration_type  VARCHAR(30);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS opp_id             VARCHAR(100);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS description        TEXT;
