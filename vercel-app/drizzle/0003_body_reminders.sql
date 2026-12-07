CREATE TABLE IF NOT EXISTS body_reminders (
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('weight', 'measurements')),
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  frequency TEXT NOT NULL,
  day INTEGER,
  time TEXT NOT NULL CHECK (
    time GLOB '[0-2][0-9]:[0-5][0-9]' AND substr(time, 1, 2) <= '23'
  ),
  anchor_date TEXT NOT NULL CHECK (
    anchor_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    AND date(anchor_date, '+0 days') IS anchor_date
  ),
  CHECK (
    (kind = 'weight' AND frequency IN ('weekly', 'biweekly') AND day IS NOT NULL AND day BETWEEN 0 AND 6)
    OR (kind = 'measurements' AND frequency = 'every15' AND day IS NULL)
    OR (kind = 'measurements' AND frequency = 'monthly' AND day IS NOT NULL AND day BETWEEN 1 AND 31)
  )
  ,PRIMARY KEY (owner_id,kind)
) STRICT;
