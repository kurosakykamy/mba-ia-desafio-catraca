-- Catraca schema. Applied idempotently by src/db/migrate.ts (IF NOT EXISTS everywhere),
-- so it is safe to run against an existing database.

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  role          TEXT NOT NULL CHECK (role IN ('organizer', 'participant')),
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id           TEXT PRIMARY KEY,
  organizer_id TEXT NOT NULL REFERENCES users (id),
  name         TEXT NOT NULL,
  starts_at    TIMESTAMPTZ NOT NULL,
  venue        TEXT NOT NULL,
  capacity     INTEGER NOT NULL CHECK (capacity >= 1),
  price_cents  INTEGER NOT NULL CHECK (price_cents > 0),
  status       TEXT NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft', 'published', 'cancelled')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS events_organizer_id_idx ON events (organizer_id);

CREATE TABLE IF NOT EXISTS tickets (
  id                       TEXT PRIMARY KEY,
  event_id                 TEXT NOT NULL REFERENCES events (id),
  code                     TEXT NOT NULL UNIQUE,
  buyer_email              TEXT NOT NULL,
  participant_id           TEXT REFERENCES users (id),
  channel                  TEXT NOT NULL CHECK (channel IN ('storefront', 'partner')),
  status                   TEXT NOT NULL
                           CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  price_cents_at_purchase  INTEGER NOT NULL CHECK (price_cents_at_purchase > 0),
  checked_in               BOOLEAN NOT NULL DEFAULT false,
  checked_in_at            TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tickets_event_id_idx ON tickets (event_id);
CREATE INDEX IF NOT EXISTS tickets_participant_id_idx ON tickets (participant_id);
CREATE INDEX IF NOT EXISTS tickets_event_id_status_idx ON tickets (event_id, status);

CREATE TABLE IF NOT EXISTS payment_jobs (
  id            TEXT PRIMARY KEY,
  ticket_id     TEXT NOT NULL REFERENCES tickets (id),
  process_after TIMESTAMPTZ NOT NULL,
  outcome       TEXT NOT NULL CHECK (outcome IN ('approve', 'decline')),
  processed_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_jobs_pending_idx
  ON payment_jobs (process_after)
  WHERE processed_at IS NULL;
