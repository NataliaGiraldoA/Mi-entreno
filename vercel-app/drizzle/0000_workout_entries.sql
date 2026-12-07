CREATE TABLE IF NOT EXISTS workout_entries (
  owner_id TEXT NOT NULL,
  date TEXT NOT NULL,
  exercise TEXT NOT NULL,
  position INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (owner_id, date, exercise, position)
) STRICT;
