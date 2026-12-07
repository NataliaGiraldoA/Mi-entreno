import React, { useEffect, useMemo, useRef, useState } from "react";
import { defaultReminder, frequencies, latestBodyDates, reminderKinds, reminderState } from "../reminder-schedule.js";

const labels = { weight: "Peso", measurements: "Medidas corporales" };
const frequencyLabels = { weekly: "Semanal", biweekly: "Quincenal", every15: "Cada 15 días", monthly: "Mensual" };
const weekdays = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const dateLabel = day => new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" })
  .format(new Date(day + "T00:00:00Z"));
const padding = number => String(number).padStart(2, "0");
const localTime = now => { const date = new Date(now); return padding(date.getHours()) + ":" + padding(date.getMinutes()); };
const supportsNotifications = () => typeof Notification === "function" && "serviceWorker" in navigator;
let registrationPromise;

async function notificationWorker() {
  registrationPromise ??= navigator.serviceWorker.register("/body-reminders-sw.js", { scope: "/body-reminders/" })
    .then(async registration => {
      if (registration.active) return registration;
      const worker = registration.installing || registration.waiting;
      if (!worker) throw new Error("No se pudo preparar el servicio de avisos.");
      await new Promise((resolve, reject) => {
        const state = () => {
          if (worker.state === "activated") { worker.removeEventListener("statechange", state); resolve(); }
          else if (worker.state === "redundant") {
            worker.removeEventListener("statechange", state);
            reject(new Error("No se pudo activar el servicio de avisos."));
          }
        };
        worker.addEventListener("statechange", state);
        state();
      });
      return registration;
    }).catch(error => { registrationPromise = null; throw error; });
  return registrationPromise;
}

function notificationKey(reminder) {
  return "mi-entreno.body-reminder." + reminder.kind;
}

function sent(reminder) {
  try { return localStorage.getItem(notificationKey(reminder)) === reminder.due; }
  catch { return false; }
}

function copy(reminder) {
  if (reminder.kind === "weight") return reminder.overdue ? "Tienes un pesaje pendiente" : "Hoy toca pesarte";
  return reminder.overdue ? "Toca actualizar tus medidas" : "Hoy toca registrar tus medidas";
}

export function useBodyReminders({ request, measurements, today, now, ready }) {
  const [items, setItems] = useState({});
  const [status, setStatus] = useState("loading");
  const [reload, setReload] = useState(0);
  const [permission, setPermission] = useState(() => supportsNotifications() ? Notification.permission : "unsupported");
  const [notice, setNotice] = useState("");
  const pendingNotices = useRef(new Set());
  const time = localTime(now);
  const latest = useMemo(() => latestBodyDates(measurements), [measurements]);

  useEffect(() => {
    let active = true;
    request("body-reminders").then(({ reminders }) => {
      if (active) { setItems(Object.fromEntries(reminders.map(item => [item.kind, item]))); setStatus("ready"); }
    }).catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, [request, reload]);

  const schedules = useMemo(() => Object.values(items)
    .map(item => reminderState(item, latest[item.kind], today, time)).filter(Boolean), [items, latest, today, time]);

  useEffect(() => {
    if (!ready || permission !== "granted") return;
    for (const reminder of schedules) {
      const tag = reminder.kind + "-" + reminder.due;
      if (!reminder.notify || sent(reminder) || pendingNotices.current.has(tag)) continue;
      pendingNotices.current.add(tag);
      void notificationWorker().then(registration => registration.showNotification(copy(reminder), {
        body: "Abre Mi entreno para guardar el registro.",
        tag: "mi-entreno-body-" + tag,
        data: { url: "/#cuerpo" }
      })).then(() => {
        try { localStorage.setItem(notificationKey(reminder), reminder.due); } catch {}
      }).catch(() => {
        pendingNotices.current.delete(tag);
        setNotice("No se pudo enviar el aviso del dispositivo.");
      });
    }
  }, [permission, ready, schedules]);

  async function save(item) {
    const { reminder } = await request("body-reminders/" + item.kind, "PUT", item);
    setItems(current => ({ ...current, [reminder.kind]: reminder }));
  }

  async function enableNotifications() {
    if (!supportsNotifications()) return;
    try {
      const result = await Notification.requestPermission();
      if (result === "granted") await notificationWorker();
      setPermission(result);
      setNotice(result === "granted" ? "Notificaciones activadas en este dispositivo."
        : result === "denied" ? "Puedes habilitar las notificaciones en los permisos de la app." : "");
    } catch {
      setNotice("No se pudieron activar las notificaciones en este dispositivo.");
    }
  }
  return {
    items, status, schedules: ready ? schedules : [], permission, notice, save, enableNotifications,
    retry() { setStatus("loading"); setReload(value => value + 1); }
  };
}

export function ReminderBanner({ schedules, onRegister }) {
  const pending = schedules.filter(item => item.showBanner);
  if (!pending.length) return null;
  return <aside className="reminder-banner" aria-label="Registros corporales pendientes">
    <div className="reminder-copy">{pending.map(item => <p key={item.kind}>
      <strong>{copy(item)}</strong>{item.overdue && <span>Pendiente desde el {dateLabel(item.due)}</span>}
    </p>)}</div>
    <button type="button" onClick={onRegister}>Registrar ahora</button>
  </aside>;
}

function ReminderForm({ initial, today, next, onSave }) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const weight = draft.kind === "weight";
  const interval = draft.frequency === "every15";
  function update(values) { setDraft(current => ({ ...current, ...values })); setMessage(""); }
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try { await onSave(draft); setMessage("Guardado."); }
    catch (error) { setMessage(error.message || "No se pudo guardar."); }
    finally { setBusy(false); }
  }
  return <form className="reminder-form" onSubmit={save}>
    <label className="reminder-switch"><strong>{labels[draft.kind]}</strong>
      <input type="checkbox" role="switch" checked={draft.enabled} onChange={event => update({
        enabled: event.target.checked, anchor_date: !initial.enabled && draft.frequency !== "every15" ? today : draft.anchor_date
      })}/></label>
    <fieldset disabled={busy || !draft.enabled}>
      <label>Frecuencia<select value={draft.frequency} onChange={event => {
        const frequency = event.target.value;
        update({ frequency, day: weight ? draft.day : frequency === "every15" ? null : Number(today.slice(-2)),
          anchor_date: today });
      }}>{frequencies[draft.kind].map(value => <option key={value} value={value}>{frequencyLabels[value]}</option>)}</select></label>
      {weight && <label>Día<select value={draft.day} onChange={event => update({ day: Number(event.target.value), anchor_date: today })}>
        {weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>}
      {!weight && !interval && <label>Día del mes<input type="number" inputMode="numeric" min="1" max="31" step="1" required
        value={draft.day ?? ""} onChange={event => update({ day: event.target.value === "" ? null : Number(event.target.value), anchor_date: today })}/></label>}
      {!weight && interval && <label>Primer día<input type="date" required value={draft.anchor_date}
        onChange={event => update({ anchor_date: event.target.value })}/></label>}
      <label>Hora<input type="time" required value={draft.time} onChange={event => update({ time: event.target.value })}/></label>
    </fieldset>
    <div className="reminder-form-footer"><span role="status">{message || (next ? "Próximo · " + dateLabel(next.due) + " · " + next.time : "")}</span>
      <button type="submit" className="body-cta" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button></div>
  </form>;
}

export function ReminderSettings({ dialog, controller, today }) {
  const [cycle, setCycle] = useState(0);
  return <dialog className="scrim body-dialog" ref={dialog} aria-labelledby="reminder-title" onClose={() => setCycle(value => value + 1)}>
    <section className="body-sheet reminder-settings">
      <header><h2 id="reminder-title">Recordatorios</h2><button type="button" onClick={() => dialog.current.close()}>Cerrar</button></header>
      {controller.status === "loading" && <p role="status">Cargando recordatorios…</p>}
      {controller.status === "error" && <p role="alert">No se pudieron cargar. <button type="button" onClick={controller.retry}>Reintentar</button></p>}
      {controller.status === "ready" && reminderKinds.map(kind => <ReminderForm key={kind + cycle}
        initial={controller.items[kind] || defaultReminder(kind, today)} today={today} onSave={controller.save}
        next={controller.schedules.find(item => item.kind === kind)}/>)}
      <section className="reminder-device">
        <h3>Avisos del dispositivo</h3>
        <p>La app comprueba los avisos mientras está abierta.</p>
        {controller.permission === "default" && <button type="button" className="body-cta" onClick={controller.enableNotifications}>Activar notificaciones</button>}
        {controller.permission === "granted" && <p>Notificaciones permitidas en este dispositivo.</p>}
        {controller.permission === "denied" && <p>Actívalas desde los permisos del navegador.</p>}
        {controller.permission === "unsupported" && <p>Este navegador solo muestra avisos dentro de la app.</p>}
        {controller.notice && <p role="status">{controller.notice}</p>}
      </section>
    </section>
  </dialog>;
}
