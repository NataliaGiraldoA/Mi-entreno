import { bodyFields } from "../frontend/body-fields.js";
import { frequencies, reminderKinds } from "../frontend/reminder-schedule.js";
import { validDate } from "./validation.js";

export function validateMeasurement(value) {
  if (!value || typeof value.date !== "string" || !validDate(value.date)) {
    throw Object.assign(new Error("Elige una fecha válida."), { status: 400 });
  }
  const entry = { date: value.date };
  for (const { key, label } of bodyFields) {
    const measure = value[key];
    if (measure != null && (!Number.isFinite(measure) || measure <= 0 || measure > 9999)) {
      throw Object.assign(new Error(`Introduce un valor válido para ${label.toLowerCase()}.`), { status: 400 });
    }
    entry[key] = measure ?? null;
  }
  if (value.notes != null && (typeof value.notes !== "string" || value.notes.length > 1000)) {
    throw Object.assign(new Error("Las notas admiten hasta 1.000 caracteres."), { status: 400 });
  }
  entry.notes = value.notes?.trim() || null;
  if (!entry.notes && bodyFields.every(({ key }) => entry[key] === null)) {
    throw Object.assign(new Error("Introduce una medida o una nota para guardar."), { status: 400 });
  }
  return entry;
}

export function validateReminder(kind, value) {
  const valid = value && reminderKinds.includes(kind) && typeof value.enabled === "boolean" &&
    frequencies[kind].includes(value.frequency) && typeof value.anchor_date === "string" &&
    validDate(value.anchor_date) && typeof value.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.time);
  const day = value?.day;
  const rightDay = kind === "weight" ? Number.isInteger(day) && day >= 0 && day <= 6
    : value?.frequency === "monthly" ? Number.isInteger(day) && day >= 1 && day <= 31 : day === null;
  if (!valid || !rightDay) throw Object.assign(new Error("Revisa la frecuencia, el día y la hora."), { status: 400 });
  return { kind, enabled: value.enabled, frequency: value.frequency, day, time: value.time, anchor_date: value.anchor_date };
}
