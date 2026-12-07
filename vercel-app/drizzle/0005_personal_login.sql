CREATE TABLE IF NOT EXISTS personal_account (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  owner_id TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS personal_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS personal_sessions_expiry ON personal_sessions(expires_at);

CREATE TABLE IF NOT EXISTS personal_login_attempts (
  ip_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS personal_login_attempts_expiry ON personal_login_attempts(expires_at);
