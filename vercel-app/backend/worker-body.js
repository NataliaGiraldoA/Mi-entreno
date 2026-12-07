const measurementKeys = bodyFields.map(field => field.key);
const measurementColumns = ["date", ...measurementKeys, "notes"].join(", ");
const reminderColumns = "kind, enabled, frequency, day, time, anchor_date";
const reminderRow = row => ({ ...row, enabled: Boolean(row.enabled) });

export async function bodyApi(request, db, owner, path) {
  const { method } = request;
  if (path === "/api/body-measurements") {
    if (method === "GET") {
      const { results } = await db.prepare(
        `SELECT id, ${measurementColumns} FROM body_measurements
         WHERE owner_id = ? ORDER BY date DESC, id DESC`
      ).bind(owner).all();
      return json({ measurements: results });
    }
    if (method === "POST") {
      const input = validateMeasurement(await readJson(request, 8192));
      const measurement = await db.prepare(
        `INSERT INTO body_measurements (owner_id, ${measurementColumns})
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING id, ${measurementColumns}`
      ).bind(owner, input.date, ...measurementKeys.map(key => input[key]), input.notes).first();
      return json({ measurement }, 201);
    }
  }
  if (method === "GET" && path === "/api/body-reminders") {
    const { results } = await db.prepare(
      `SELECT ${reminderColumns} FROM body_reminders WHERE owner_id = ? ORDER BY kind`
    ).bind(owner).all();
    return json({ reminders: results.map(reminderRow) });
  }
  const pattern = /^\/api\/body-reminders\/(weight|measurements)$/.exec(path);
  if (method === "PUT" && pattern) {
    const item = validateReminder(pattern[1], await readJson(request, 4096));
    const saved = await db.prepare(
      `INSERT INTO body_reminders (owner_id, ${reminderColumns}) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(owner_id, kind) DO UPDATE SET enabled=excluded.enabled, frequency=excluded.frequency,
       day=excluded.day, time=excluded.time, anchor_date=excluded.anchor_date
       RETURNING ${reminderColumns}`
    ).bind(owner, item.kind, Number(item.enabled), item.frequency, item.day, item.time, item.anchor_date).first();
    return json({ reminder: reminderRow(saved) });
  }
  return null;
}
import { bodyFields } from "../frontend/body-fields.js";
import { validateMeasurement, validateReminder } from "./body-validation.js";
import { json, readJson } from "./http.mjs";
