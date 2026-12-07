import { validBackup, validCardio, validDate, validSet, validSetValue } from "./validation.js";
import { flexInsert, flexRead, flexSelect, mergeFlex } from "./flex-storage.js";
import { bodyApi } from "./worker-body.js";
import { trainingFlexApi } from "./worker-training-flex.js";
import { accountDataOwner, accountRoute } from "./worker-auth.js";
import { json, readJson, sameOrigin } from "./http.mjs";

const putSql = "INSERT INTO workout_entries (owner_id,date,exercise,position,payload) VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET payload=excluded.payload";
const importSql = `INSERT INTO workout_entries (owner_id,date,exercise,position,payload)
  SELECT ?, json_extract(value,'$[0]'), json_extract(value,'$[1]'), json_extract(value,'$[2]'), json_extract(value,'$[3]')
  FROM json_each(?) WHERE true ON CONFLICT DO NOTHING`;

async function readSessions(db, owner) {
  const { results } = await db.prepare(
    "SELECT date, exercise, position, payload FROM workout_entries WHERE owner_id = ? ORDER BY date, exercise, position"
  ).bind(owner).all();
  const sessions = {};
  for (const row of results) {
    const session = sessions[row.date] ??= { lifts: {}, cardio: null };
    const data = JSON.parse(row.payload);
    if (row.exercise === "") session.cardio = data;
    else (session.lifts[row.exercise] ??= [])[row.position] = data;
  }
  const meta = await db.prepare(flexSelect).bind(owner).all();
  return mergeFlex(sessions, meta.results);
}

async function mergeBackup(db, owner, backup) {
  const writes = [];
  let entries = [];
  function flush() {
    if (!entries.length) return;
    writes.push(db.prepare(importSql).bind(owner, JSON.stringify(entries)));
    entries = [];
  }
  function add(day, exercise, position, data) {
    const payload = "minutes" in data ? { minutes: data.minutes, done: data.done }
      : { kg: data.kg, reps: data.reps, done: data.done };
    entries.push([day, exercise, position, JSON.stringify(payload)]);
    if (entries.length === 200) flush();
  }
  for (const [day, session] of Object.entries(backup.sessions)) {
    for (const kind of ["layout", "completion"]) {
      if (session[kind]) writes.push(db.prepare(flexInsert + " ON CONFLICT DO NOTHING")
        .bind(owner, kind, day, JSON.stringify(session[kind])));
    }
    for (const [exercise, sets] of Object.entries(session.lifts)) {
      sets.forEach((set, position) => { if (set) add(day, exercise, position, set); });
    }
    if (session.cardio) add(day, "", 0, session.cardio);
  }
  flush();
  if (writes.length) await db.batch(writes);
}

async function api(request, env, path, origin) {
  if (path.startsWith("/api/auth/")) return await accountRoute(request, env.DB, path, origin);
  const owner = await accountDataOwner(request, env.DB);
  if (!owner) return json({ error: "Inicia sesión en Mi entreno." }, 401);
  const { method } = request;
  if (method === "GET" && path === "/api/health") return json({ app: "mi-entreno" });
  if (method === "GET" && path === "/api/sessions") return json(await readSessions(env.DB, owner));
  if (method !== "GET" && !sameOrigin(request, origin)) {
    return json({ error: "Abre Mi entreno para guardar los datos." }, 403);
  }
  if (path.startsWith("/api/body-")) {
    return await bodyApi(request, env.DB, owner, path) || json({ error: "Ruta no encontrada." }, 404);
  }
  const flexResponse = await trainingFlexApi(request, env.DB, owner, path);
  if (flexResponse) return flexResponse;

  if (method === "POST" && path === "/api/backups") {
    const backup = await readJson(request, 8 * 1024 * 1024);
    if (!validBackup(backup)) return json({ error: "Elige un archivo JSON descargado desde Mi entreno." }, 400);
    await mergeBackup(env.DB, owner, backup);
    return json(await readSessions(env.DB, owner));
  }
  const route = /^\/api\/sessions\/([^/]+)\/(cardio|sets\/([a-z0-9-]+)\/(\d+))$/.exec(path);
  if (method === "PUT" && route) {
    const [, day, kind, exercise, index] = route;
    const entry = await readJson(request, 4096);
    const cardio = kind === "cardio";
    const position = cardio ? 0 : Number(index);
    const snapshot = cardio ? null : await env.DB.prepare(flexRead).bind(owner, "layout", day).first();
    const valid = cardio ? validCardio(entry) : snapshot
      ? JSON.parse(snapshot.payload).exercises.some(item => item.id === exercise && item.slots.includes(position)) && validSetValue(entry)
      : validSet(exercise, position, entry);
    if (!validDate(day) || !valid) {
      return json({ error: "Revisa la fecha y los valores del registro." }, 400);
    }
    const payload = cardio ? { minutes: entry.minutes, done: entry.done }
      : { kg: entry.kg, reps: entry.reps, done: entry.done };
    await env.DB.prepare(putSql).bind(owner, day, exercise || "", position, JSON.stringify(payload)).run();
    return json({ saved: true });
  }
  return json({ error: "Ruta no encontrada." }, 404);
}

export async function handleApi(request, db, path) {
  try {
    return await api(request, { DB: db }, path, new URL(request.url).origin);
  } catch (error) {
    if (!error.status) console.error("Mi entreno:", error.code || error.name);
    return json({ error: error.status ? error.message : "No se pudo completar la operación. Inténtalo de nuevo." }, error.status || 500);
  }
}
