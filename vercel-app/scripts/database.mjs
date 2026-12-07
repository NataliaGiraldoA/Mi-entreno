import { readFile, readdir } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { bodyFields } from "../frontend/body-fields.js";
import { accountHash, accountRandom } from "../backend/password.mjs";

const migrations = new URL("../drizzle/", import.meta.url);
const records = {
  workout_entries: ["date", "exercise", "position", "payload"],
  training_flex: ["kind", "entry_key", "payload"],
  body_measurements: ["id", "date", ...bodyFields.map(field => field.key), "notes"],
  body_reminders: ["kind", "enabled", "frequency", "day", "time", "anchor_date"]
};

const listOwners = db => db.execute(Object.keys(records)
  .map(table => `SELECT owner_id FROM ${table}`).join(" UNION "));
const storedAccount = async db => (await db.execute("SELECT owner_id FROM personal_account WHERE id=1")).rows[0];

export async function ensureSchema(db) {
  const scripts = (await readdir(migrations)).filter(file => /^\d+_.*\.sql$/.test(file)).sort();
  const combined = await Promise.all(scripts.map(file => readFile(new URL(file, migrations), "utf8")));
  await db.executeMultiple(combined.join("\n"));
}

export async function createAccount(db, credentials) {
  const transaction = await db.transaction("write");
  try {
    if (await storedAccount(transaction)) throw new Error("Ya existe una cuenta en esta base. Usa tu contraseña actual.");
    const { rows } = await listOwners(transaction);
    if (rows.length > 1) throw new Error("Hay varios propietarios en la base. Se necesita un respaldo de una sola cuenta.");
    const owner = rows[0]?.owner_id ?? accountRandom(24);
    const salt = accountRandom(16);
    await transaction.execute({
      sql: "INSERT INTO personal_account (id,owner_id,email,salt,password_hash) VALUES (1,?,?,?,?)",
      args: [owner, credentials.email, salt, accountHash(credentials.password, salt)]
    });
    await transaction.commit();
  } finally {
    transaction.close();
  }
}

export async function databaseSummary(db) {
  const counts = await Promise.all(Object.keys(records).map(async table =>
    [table, (await db.execute(`SELECT count(*) AS total FROM ${table}`)).rows[0].total]));
  return { account: Boolean(await storedAccount(db)), ...Object.fromEntries(counts) };
}

export async function importSQLite(db, file) {
  const source = new DatabaseSync(file, { readOnly: true });
  let transaction;
  try {
    const tables = new Set(source.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(row => row.name));
    if (![...Object.keys(records), "workout_sets", "cardio_sessions"].some(table => tables.has(table))) {
      throw new Error("Este archivo no contiene las tablas de Mi entreno.");
    }
    const account = tables.has("personal_account")
      ? source.prepare("SELECT owner_id,email,salt,password_hash FROM personal_account WHERE id=1").get() : null;
    const owners = new Set(account ? [account.owner_id] : []);
    for (const table of Object.keys(records).filter(name => tables.has(name))) {
      if (!source.prepare(`PRAGMA table_info(${table})`).all().some(column => column.name === "owner_id")) continue;
      for (const { owner_id } of source.prepare(`SELECT DISTINCT owner_id FROM ${table}`).all()) owners.add(owner_id);
    }
    if (owners.size > 1) throw new Error("El respaldo contiene registros de más de una cuenta.");
    const owner = owners.values().next().value ?? accountRandom(24);
    transaction = await db.transaction("write");
    if (await storedAccount(transaction) || (await listOwners(transaction)).rows.length) {
      throw new Error("Importa el archivo en una base nueva antes de crear tu cuenta para evitar duplicados.");
    }
    const writes = [];
    const insert = (table, columns, values) => ({
      sql: `INSERT INTO ${table} (owner_id,${columns.join(",")}) VALUES (${Array(values.length + 1).fill("?").join(",")})`,
      args: [owner, ...values]
    });
    for (const [table, columns] of Object.entries(records)) {
      if (!tables.has(table)) continue;
      for (const row of source.prepare(`SELECT ${columns.join(",")} FROM ${table}`).iterate()) {
        writes.push(insert(table, columns, columns.map(column => row[column])));
      }
    }
    if (!tables.has("workout_entries") && tables.has("workout_sets")) {
      for (const { date, exercise, position, kg, reps, done } of source.prepare("SELECT * FROM workout_sets").iterate()) {
        writes.push(insert("workout_entries", records.workout_entries, [date, exercise, position, JSON.stringify({ kg, reps, done: !!done })]));
      }
    }
    if (!tables.has("workout_entries") && tables.has("cardio_sessions")) {
      for (const { date, minutes, done } of source.prepare("SELECT * FROM cardio_sessions").iterate()) {
        writes.push(insert("workout_entries", records.workout_entries, [date, "", 0, JSON.stringify({ minutes, done: !!done })]));
      }
    }
    if (account) writes.push({
      sql: "INSERT INTO personal_account (id,owner_id,email,salt,password_hash) VALUES (1,?,?,?,?)",
      args: [owner, account.email, account.salt, account.password_hash]
    });
    for (let index = 0; index < writes.length; index += 100) await transaction.batch(writes.slice(index, index + 100));
    await transaction.commit();
  } finally {
    transaction?.close();
    source.close();
  }
}
