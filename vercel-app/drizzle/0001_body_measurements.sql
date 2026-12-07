CREATE TABLE IF NOT EXISTS body_measurements (
  id INTEGER PRIMARY KEY,
  owner_id TEXT NOT NULL,
  date TEXT NOT NULL CHECK (
    date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    AND date(date, '+0 days') IS date
  ),
  weight_kg REAL CHECK (weight_kg > 0 AND weight_kg <= 9999),
  waist_cm REAL CHECK (waist_cm > 0 AND waist_cm <= 9999),
  hips_cm REAL CHECK (hips_cm > 0 AND hips_cm <= 9999),
  thigh_cm REAL CHECK (thigh_cm > 0 AND thigh_cm <= 9999),
  chest_cm REAL CHECK (chest_cm > 0 AND chest_cm <= 9999),
  arm_cm REAL CHECK (arm_cm > 0 AND arm_cm <= 9999),
  shoulders_cm REAL CHECK (shoulders_cm > 0 AND shoulders_cm <= 9999),
  notes TEXT CHECK (length(notes) <= 1000),
  CHECK (COALESCE(weight_kg, waist_cm, hips_cm, thigh_cm, chest_cm, arm_cm, shoulders_cm) IS NOT NULL
    OR NULLIF(trim(notes), '') IS NOT NULL)
) STRICT;
