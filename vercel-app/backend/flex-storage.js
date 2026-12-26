import { week } from "../frontend/routine.js";
import { dayIndex, makeLayout } from "../frontend/training-flex.js";

export const flexSelect = "SELECT kind, entry_key, payload FROM training_flex WHERE owner_id = ?";
export const flexRead = flexSelect + " AND kind = ? AND entry_key = ?";
export const flexInsert = "INSERT INTO training_flex (owner_id,kind,entry_key,payload) VALUES (?,?,?,?)";
export const flexUpsert = flexInsert + " ON CONFLICT DO UPDATE SET payload=excluded.payload";
export const flexCAS = flexInsert + " ON CONFLICT DO UPDATE SET payload=excluded.payload WHERE training_flex.payload = ?";

export function mergeFlex(sessions, rows) {
  const templates = {};
  for (const row of rows) {
    const data = JSON.parse(row.payload);
    if (row.kind === "template") { templates[row.entry_key] = data; continue; }
    const day = sessions[row.entry_key] ??= { lifts: {}, cardio: null };
    day[row.kind] = data;
    if (row.kind === "layout") {
      for (const [id, sets] of Object.entries(day.lifts)) {
        const item = data.exercises.find(exercise => exercise.id === id);
        if (!item) { delete day.lifts[id]; continue; }
        day.lifts[id] = sets.map((set, slot) => item.slots.includes(slot) ? set : null);
      }
    }
  }
  return { sessions, templates };
}

export function templateLayout(date) {
  return makeLayout(week[dayIndex(date)].exercises);
}

export function normalizedExercises(items, layout = false) {
  if (!Array.isArray(items) || items.length > 32) return null;
  const result = [];
  const ids = new Set();
  for (const item of items) {
    if (!item || typeof item.id !== "string" || !/^[a-z][a-z0-9-]{0,63}$/.test(item.id) || ids.has(item.id) ||
        typeof item.name !== "string" || !item.name.trim() || item.name.length > 80 ||
        !Number.isInteger(item.sets) || item.sets < 1 || item.sets > 40 ||
        !Number.isInteger(item.reps ?? 10) || (item.reps ?? 10) < 1 || (item.reps ?? 10) > 999) return null;
    const exercise = { id: item.id, name: item.name.trim(), sets: item.sets, reps: item.reps ?? 10,
      side: typeof item.side === "string" ? item.side.slice(0, 40) : "" };
    if (item.repsMax != null) {
      if (!Number.isInteger(item.repsMax) || item.repsMax < exercise.reps || item.repsMax > 999) return null;
      exercise.repsMax = item.repsMax;
    }
    if (layout) {
      if (!Array.isArray(item.slots) || item.slots.length > 50 || new Set(item.slots).size !== item.slots.length ||
          !Number.isInteger(item.nextSlot) || item.nextSlot < item.sets || item.nextSlot > 1000 ||
          item.slots.some(slot => !Number.isInteger(slot) || slot < 0 || slot >= item.nextSlot)) return null;
      exercise.slots = item.slots;
      exercise.nextSlot = item.nextSlot;
    }
    ids.add(item.id);
    result.push(exercise);
  }
  return result;
}

export function completionRecord(input) {
  if (!Number.isInteger(input?.duration_ms) || input.duration_ms < 0 || input.duration_ms > 86400000) return null;
  return { duration_ms: input.duration_ms, finished_at: new Date().toISOString() };
}
