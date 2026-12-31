DROP TABLE IF EXISTS appointment_persons;
DROP TABLE IF EXISTS appointments;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS people;

CREATE TABLE sessions (
    id          SERIAL PRIMARY KEY,
    code        VARCHAR(20) NOT NULL,
    title       VARCHAR(255) NOT NULL,
    type        VARCHAR(100),
    day         SMALLINT NOT NULL,
    start_time  TIME NOT NULL,
    end_time    TIME NOT NULL,
    room        VARCHAR(100),
    track       TEXT,
    speakers    TEXT,
    description TEXT
);

CREATE TABLE people (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    role_group  VARCHAR(20) NOT NULL
);

CREATE TABLE appointments (
    id                  SERIAL PRIMARY KEY,
    group_id            UUID DEFAULT gen_random_uuid(),
    person_id           INTEGER REFERENCES people(id) ON DELETE CASCADE,
    title               VARCHAR(255) NOT NULL,
    type                VARCHAR(30) NOT NULL DEFAULT 'meeting',
    session_id          INTEGER REFERENCES sessions(id) ON DELETE SET NULL,
    day                 SMALLINT NOT NULL,
    start_time          TIME NOT NULL,
    end_time            TIME NOT NULL,
    location            VARCHAR(100),
    notes               TEXT,
    meeting_type        VARCHAR(30),
    responsible         VARCHAR(255),
    company             VARCHAR(255),
    client_participants TEXT,
    sap_participants    TEXT,
    acceleration_type   VARCHAR(30),
    opp_id              VARCHAR(100),
    description         TEXT,
    confirmed           BOOLEAN DEFAULT false,
    invites_sent        BOOLEAN DEFAULT false,
    registered_system   BOOLEAN DEFAULT false,
    post_status         VARCHAR(30) DEFAULT 'pending',
    post_note           TEXT
);

CREATE TABLE IF NOT EXISTS keynotes (
    id         SERIAL PRIMARY KEY,
    day        INTEGER NOT NULL CHECK (day IN (1, 2)),
    start_time VARCHAR(8) NOT NULL,
    end_time   VARCHAR(8) NOT NULL,
    title      VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE appointment_persons (
    appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    person_id      INTEGER NOT NULL REFERENCES people(id)      ON DELETE CASCADE,
    PRIMARY KEY (appointment_id, person_id)
);

CREATE INDEX idx_appt_persons_person ON appointment_persons(person_id);
CREATE INDEX idx_appt_persons_appt   ON appointment_persons(appointment_id);
