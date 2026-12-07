import { week } from "../frontend/routine.js";

const allowedSets = new Map();
for (const { exercises } of week) {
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
  return Number.isInteger(position) && position >= 0 && position < allowedSets.get(id) &&
    object(set) && typeof set.done === "boolean" &&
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
      Object.entries(session.lifts).every(([id, sets]) =>
        allowedSets.has(id) && Array.isArray(sets) && sets.length <= allowedSets.get(id) &&
        sets.every((set, index) => set === null || validSet(id, index, set))));
}
