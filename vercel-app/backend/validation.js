import { legacyWeek, week } from "../frontend/routine.js";
import { normalizedExercises } from "./flex-storage.js";

const allowedSets = new Map();
for (const { exercises } of [...legacyWeek, ...week]) {
  for (const item of exercises) allowedSets.set(item.id, Math.max(item.sets, allowedSets.get(item.id) || 0));
}

export function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const object = value => Boolean(value && typeof value === "object" && !Array.isArray(value));
const integer = (value, max) => Number.isInteger(value) && value > 0 && value <= max;

export function validSet(id, position, set) {
  return Number.isInteger(position) && position >= 0 && position < allowedSets.get(id) && validSetValue(set);
}

export function validSetValue(set) {
  return object(set) && typeof set.done === "boolean" &&
    (integer(set.reps, 999) || (!set.done && set.reps === null)) &&
    (set.kg === null || (Number.isFinite(set.kg) && set.kg >= 0 && set.kg <= 9999));
}

export function validCardio(cardio) {
  return object(cardio) && integer(cardio.minutes, 1440) && typeof cardio.done === "boolean";
}

export function validBackup(backup) {
  return backup?.version === 1 && object(backup.sessions) &&
    Object.entries(backup.sessions).every(([date, session]) =>
      validDate(date) && object(session) && object(session.lifts) &&
      (session.cardio === null || validCardio(session.cardio)) &&
      (session.layout == null || normalizedExercises(session.layout.exercises, true)) &&
      (session.completion == null || (Number.isInteger(session.completion.duration_ms) &&
        session.completion.duration_ms >= 0 && session.completion.duration_ms <= 86400000 &&
        typeof session.completion.finished_at === "string" && Number.isFinite(Date.parse(session.completion.finished_at)))) &&
      Object.entries(session.lifts).every(([id, sets]) =>
        Array.isArray(sets) && (session.layout
          ? sets.length <= 1000 && sets.every((set, index) => set === null ||
            (session.layout.exercises.some(item => item.id === id && item.slots.includes(index)) && validSetValue(set)))
          : allowedSets.has(id) && sets.length <= allowedSets.get(id) &&
            sets.every((set, index) => set === null || validSet(id, index, set)))));
}
