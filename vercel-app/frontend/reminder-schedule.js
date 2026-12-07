import { bodyFields } from "./body-fields.js";

export const reminderKinds = ["weight", "measurements"];
export const frequencies = {
  weight: ["weekly", "biweekly"],
  measurements: ["every15", "monthly"]
};

const millisecondsPerDay = 86400000;
const utc = day => new Date(day + "T00:00:00Z");
const isoDay = date => date.toISOString().slice(0, 10);
const addDays = (day, offset) => isoDay(new Date(utc(day).getTime() + offset * millisecondsPerDay));

export function defaultReminder(kind, today) {
  return {
    kind, enabled: false, frequency: kind === "weight" ? "weekly" : "every15",
    day: kind === "weight" ? 1 : null, time: "07:30", anchor_date: today
  };
}

export function latestBodyDates(measurements) {
  const latest = { weight: null, measurements: null };
  const zones = bodyFields.slice(1);
  for (const entry of measurements) {
    if (entry.weight_kg != null && (!latest.weight || entry.date > latest.weight)) latest.weight = entry.date;
    if (zones.some(({ key }) => entry[key] != null) && (!latest.measurements || entry.date > latest.measurements)) {
      latest.measurements = entry.date;
    }
  }
  return latest;
}

function monthSlot(day, target, nextMonth = false) {
  const month = utc(day);
  const offset = nextMonth ? 1 : 0;
  const last = new Date(month);
  last.setUTCDate(1);
  last.setUTCMonth(last.getUTCMonth() + offset + 1);
  last.setUTCDate(0);
  month.setUTCDate(1);
  month.setUTCMonth(month.getUTCMonth() + offset);
  month.setUTCDate(Math.min(target, last.getUTCDate()));
  return isoDay(month);
}

export function nextReminder(reminder, lastDate) {
  if (!reminder.enabled) return null;
  const afterLast = lastDate ? addDays(lastDate, 1) : reminder.anchor_date;
  const threshold = afterLast > reminder.anchor_date ? afterLast : reminder.anchor_date;
  if (reminder.frequency === "monthly") {
    const sameMonth = monthSlot(threshold, reminder.day);
    return sameMonth < threshold ? monthSlot(threshold, reminder.day, true) : sameMonth;
  }
  const offset = reminder.kind === "weight"
    ? (reminder.day - utc(reminder.anchor_date).getUTCDay() + 7) % 7 : 0;
  const first = addDays(reminder.anchor_date, offset);
  if (first >= threshold) return first;
  const step = { weekly: 7, biweekly: 14, every15: 15 }[reminder.frequency];
  const elapsed = (utc(threshold) - utc(first)) / millisecondsPerDay;
  return addDays(first, Math.ceil(elapsed / step) * step);
}

export function reminderState(reminder, lastDate, today, time) {
  const due = nextReminder(reminder, lastDate);
  if (!due) return null;
  return {
    ...reminder, due, overdue: due < today,
    showBanner: due <= today,
    notify: due < today || (due === today && time >= reminder.time)
  };
}
