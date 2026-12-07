CREATE TABLE IF NOT EXISTS training_flex (
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('template', 'layout', 'completion')),
  entry_key TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  PRIMARY KEY (owner_id, kind, entry_key)
) STRICT;
