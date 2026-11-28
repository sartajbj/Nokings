PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  city TEXT NOT NULL,
  state_code TEXT NOT NULL CHECK (length(state_code) = 2),
  venue_name TEXT,
  public_address TEXT,
  starts_at TEXT NOT NULL,
  ends_at TEXT,
  timezone TEXT,
  organizer_name TEXT,
  source_url TEXT NOT NULL,
  source_label TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','verified','updated','cancelled','completed','rejected')),
  verified_at TEXT,
  last_checked_at TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  archived_at TEXT,
  CHECK (ends_at IS NULL OR ends_at >= starts_at)
);

CREATE INDEX IF NOT EXISTS idx_events_public_date
  ON events(status, starts_at, state_code, city);
CREATE INDEX IF NOT EXISTS idx_events_state_city
  ON events(state_code, city, starts_at);

CREATE TABLE IF NOT EXISTS event_audit_log (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  note TEXT,
  actor TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_event_audit_event_time
  ON event_audit_log(event_id, created_at DESC);

CREATE TABLE IF NOT EXISTS event_submissions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  city TEXT NOT NULL,
  state_code TEXT NOT NULL CHECK (length(state_code) = 2),
  starts_at TEXT NOT NULL,
  source_url TEXT NOT NULL,
  submitter_email TEXT,
  notes TEXT,
  moderation_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (moderation_status IN ('pending','reviewing','accepted','rejected')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_submissions_status_date
  ON event_submissions(moderation_status, created_at DESC);
