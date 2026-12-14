-- KineticType CV Cloud Platform — PostgreSQL 16 Production Schema
-- Matches docs/design/kinetictype-cv-platform.md

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  handle TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  oauth_provider TEXT,
  oauth_sub TEXT,
  verified_keystrokes BIGINT NOT NULL DEFAULT 0,
  cumulative_seconds BIGINT NOT NULL DEFAULT 0,
  best_wpm INTEGER NOT NULL DEFAULT 0,
  elo_rating INTEGER NOT NULL DEFAULT 1200,
  supporter_tier TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (oauth_provider, oauth_sub)
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS typing_runs (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  layout_id TEXT NOT NULL DEFAULT 'QWERTY_ANSI',
  net_wpm INTEGER NOT NULL,
  accuracy_pct INTEGER NOT NULL,
  form_compliance_pct INTEGER,
  has_real_camera BOOLEAN NOT NULL DEFAULT FALSE,
  verified_keystrokes_delta INTEGER NOT NULL DEFAULT 0,
  duration_sec REAL NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_typing_runs_user_created ON typing_runs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_typing_runs_camera_lang ON typing_runs (language, net_wpm DESC) WHERE has_real_camera = TRUE;

-- Hot batch audit logs partitioned monthly for 30-day retention + R2 Parquet archival
CREATE TABLE IF NOT EXISTS verified_batches (
  idempotency_key TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  accepted BOOLEAN NOT NULL,
  verified_delta INTEGER NOT NULL DEFAULT 0,
  iki_std_dev_ms REAL,
  max_burst_500ms INTEGER NOT NULL,
  vision_coverage_pct REAL NOT NULL,
  flags TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (idempotency_key, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE IF NOT EXISTS verified_batches_default
  PARTITION OF verified_batches DEFAULT;

CREATE TABLE IF NOT EXISTS global_counters (
  key TEXT PRIMARY KEY,
  value BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO global_counters (key, value)
VALUES ('verified_keystrokes', 0), ('practiced_seconds', 0)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS contests (
  id TEXT PRIMARY KEY,
  cadence TEXT NOT NULL CHECK (cadence IN ('daily', 'weekly', 'monthly')),
  language TEXT NOT NULL,
  difficulty_tier TEXT NOT NULL,
  prompt_seed BIGINT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('scheduled', 'active', 'finalized'))
);

CREATE TABLE IF NOT EXISTS contest_entries (
  contest_id TEXT NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  best_score REAL NOT NULL,
  best_net_wpm INTEGER NOT NULL,
  accuracy_pct INTEGER NOT NULL,
  form_compliance_pct INTEGER,
  rating_delta INTEGER NOT NULL DEFAULT 0,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (contest_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_contest_standings
  ON contest_entries (contest_id, best_score DESC, best_net_wpm DESC, submitted_at ASC);

CREATE TABLE IF NOT EXISTS book_progress (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id TEXT NOT NULL,
  chapter_index INTEGER NOT NULL DEFAULT 0,
  completed_chapters INTEGER[] NOT NULL DEFAULT '{}',
  last_typed_chars INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, book_id)
);

CREATE TABLE IF NOT EXISTS custom_layouts (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  source TEXT NOT NULL,
  is_split BOOLEAN NOT NULL DEFAULT FALSE,
  keys_json JSONB NOT NULL,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_custom_layouts_user ON custom_layouts (user_id);

CREATE TABLE IF NOT EXISTS donation_events (
  provider_event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  user_handle TEXT,
  amount_cents INTEGER NOT NULL,
  tier TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
