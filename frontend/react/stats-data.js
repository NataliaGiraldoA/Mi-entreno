import { week } from "../routine.js";

export const exerciseNames = Object.fromEntries(
  week.flatMap(({ exercises }) => exercises.map(({ id, name }) => [id, name]))
);

export function moveDate(day, days) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function monday(day) {
  const dayOfWeek = new Date(day + "T00:00:00Z").getUTCDay();
  return moveDate(day, -((dayOfWeek + 6) % 7));
}

export function setVolume(set) {
  return set?.done && set.kg > 0 ? set.kg * set.reps : 0;
}

export function summarizeSessions(sessions) {
  const exercises = {};
  const weeks = {};
  const days = {};

  for (const [date, session] of Object.entries(sessions).sort(([a], [b]) => a.localeCompare(b))) {
    let doneCount = 0;
    let volume = 0;
    for (const [id, sets] of Object.entries(session.lifts)) {
      if (!Object.hasOwn(exerciseNames, id)) continue;
      let bestSet = null;
      for (const set of sets) {
        if (!set?.done) continue;
        doneCount++;
        if (!(set.kg > 0)) continue;
        volume += setVolume(set);
        if (!bestSet || better(set, bestSet)) bestSet = set;
      }
      if (bestSet) {
        const exercise = exercises[id] ??= { points: [], record: null };
        const point = { date, kg: bestSet.kg, reps: bestSet.reps };
        exercise.points.push(point);
        if (!exercise.record || better(point, exercise.record)) exercise.record = point;
      }
    }
    const cardio = session.cardio?.done ? session.cardio.minutes : 0;
    if (doneCount || cardio) days[date] = { sets: doneCount, cardio };
    if (volume) {
      const start = monday(date);
      weeks[start] = (weeks[start] || 0) + volume;
    }
  }
  return { exercises, weeks, days };
}

function better(set, reference) {
  return set.kg > reference.kg || (set.kg === reference.kg && set.reps > reference.reps);
}

export function recentWeeks(volumes, today, count = 8) {
  const current = monday(today);
  return Array.from({ length: count }, (_, index) => {
    const start = moveDate(current, (index - count + 1) * 7);
    return { start, end: moveDate(start, 6), kg: volumes[start] || 0 };
  });
}

export function moveMonth(month, offset) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function calendarCells(month) {
  const first = month + "-01";
  const next = moveMonth(month, 1) + "-01";
  const pad = (new Date(first + "T00:00:00Z").getUTCDay() + 6) % 7;
  const cells = Array(pad).fill(null);
  for (let day = first; day < next; day = moveDate(day, 1)) cells.push(day);
  while (cells.length % 7) cells.push(null);
  return cells;
}
