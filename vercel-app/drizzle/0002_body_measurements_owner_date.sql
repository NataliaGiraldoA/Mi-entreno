CREATE INDEX IF NOT EXISTS body_measurements_owner_date_idx ON body_measurements (owner_id, date DESC, id DESC);
