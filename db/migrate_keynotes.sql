CREATE TABLE IF NOT EXISTS keynotes (
    id         SERIAL PRIMARY KEY,
    day        INTEGER NOT NULL CHECK (day IN (1, 2)),
    start_time VARCHAR(8) NOT NULL,
    end_time   VARCHAR(8) NOT NULL,
    title      VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);
