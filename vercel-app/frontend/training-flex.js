import { legacyWeek, week } from "./routine.js";

export const slotOrder = item => item.slots ?? Array.from({ length: item.sets }, (_, i) => i);
export const repTarget = ({ reps = 10, repsMax }) => repsMax > reps ? `${reps}–${repsMax}` : String(reps);
export const dayIndex = day => (new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7;
export const workoutFor = (date, session, templates = {}) => {
  const index = dayIndex(date);
  const base = week[index];
  // Older logs can lack a saved layout. Use the original exercises for those records.
  const legacy = !session?.layout && (Object.keys(session?.lifts ?? {}).length || session?.cardio?.done);
  if (legacy) return legacyWeek[index];
  return { ...base, exercises: session?.layout?.exercises ?? templates[index] ?? base.exercises };
};

export function makeLayout(exercises) {
  return { exercises: exercises.map(item => ({
    ...item, slots: slotOrder(item), nextSlot: item.nextSlot ?? item.sets
  })) };
}

export function entryCatalog(sessions, templates = {}) {
  const catalog = Object.fromEntries([...legacyWeek, ...week].flatMap(day => day.exercises.map(item => [item.id, item.name])));
  for (const items of Object.values(templates)) for (const item of items) catalog[item.id] = item.name;
  for (const session of Object.values(sessions)) {
    for (const item of session.layout?.exercises || []) catalog[item.id] = item.name;
  }
  return catalog;
}

export function workoutSummary(date, sessions, plan, duration) {
  const session = sessions[date];
  let volume = 0;
  let count = 0;
  let planned = 0;
  const records = [];
  for (const item of plan.exercises) {
    const slots = slotOrder(item);
    planned += slots.length;
    let peak = 0;
    for (const slot of slots) {
      const set = session?.lifts[item.id]?.[slot];
      if (!set?.done) continue;
      count++;
      volume += (set.kg || 0) * set.reps;
      peak = Math.max(peak, set.kg || 0);
    }
    if (!peak) continue;
    let previous = 0;
    for (const [day, prior] of Object.entries(sessions)) {
      if (day >= date) continue;
      for (const set of prior.lifts[item.id] || []) if (set?.done) previous = Math.max(previous, set.kg || 0);
    }
    if (previous > 0 && peak > previous) records.push({ id: item.id, name: item.name, kg: peak });
  }
  return { duration, volume, count, planned, records };
}
