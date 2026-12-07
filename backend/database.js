import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export function openDatabase(path) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS workout_sets (
      date TEXT NOT NULL,
      exercise TEXT NOT NULL,
      position INTEGER NOT NULL,
      kg REAL,
      reps INTEGER,
      done INTEGER NOT NULL CHECK (done IN (0, 1)),
      PRIMARY KEY (date, exercise, position)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS cardio_sessions (
      date TEXT PRIMARY KEY,
      minutes INTEGER NOT NULL,
      done INTEGER NOT NULL CHECK (done IN (0, 1))
    ) STRICT;
  `);
  const listSets = db.prepare("SELECT * FROM workout_sets ORDER BY date, exercise, position");
  const listCardio = db.prepare("SELECT * FROM cardio_sessions ORDER BY date");
  const insertSet = "INSERT INTO workout_sets (date,exercise,position,kg,reps,done) VALUES (?,?,?,?,?,?)";
  const insertCardio = "INSERT INTO cardio_sessions (date,minutes,done) VALUES (?,?,?)";
  const upsertSet = db.prepare(insertSet + " ON CONFLICT DO UPDATE SET kg=excluded.kg,reps=excluded.reps,done=excluded.done");
  const upsertCardio = db.prepare(insertCardio + " ON CONFLICT DO UPDATE SET minutes=excluded.minutes,done=excluded.done");
  const importSet = db.prepare(insertSet + " ON CONFLICT DO NOTHING");
  const importCardio = db.prepare(insertCardio + " ON CONFLICT DO NOTHING");

  function sessions() {
    const result = {};
    const session = date => result[date] ??= { lifts: {}, cardio: null };
    for (const row of listSets.iterate()) {
      const sets = session(row.date).lifts[row.exercise] ??= [];
      sets[row.position] = { kg: row.kg, reps: row.reps, done: Boolean(row.done) };
    }
    for (const row of listCardio.iterate()) {
      session(row.date).cardio = { minutes: row.minutes, done: Boolean(row.done) };
    }
    return result;
  }

  function importBackup(backup) {
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const [date, session] of Object.entries(backup.sessions)) {
        for (const [id, sets] of Object.entries(session.lifts)) {
          sets.forEach((set, position) => {
            if (set) importSet.run(date, id, position, set.kg, set.reps, Number(set.done));
          });
        }
        if (session.cardio) importCardio.run(date, session.cardio.minutes, Number(session.cardio.done));
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return sessions();
  }

  return {
    sessions,
    saveSet: (date, id, position, set) => upsertSet.run(date, id, position, set.kg, set.reps, Number(set.done)),
    saveCardio: (date, cardio) => upsertCardio.run(date, cardio.minutes, Number(cardio.done)),
    importBackup,
    close: () => db.close()
  };
}
