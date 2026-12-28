import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { registerEditorialFonts } from "./editorial-fonts.js";
import { week } from "../routine.js";
import { adjustRest, chime, defaultRest, elapsed, emptyClock, formatTime, prepareChime, readTiming, writeTiming } from "./timing.js";
import { Statistics } from "./stats.jsx";
import { BodyProgress, MeasurementSheet, useBodyMeasurements } from "./body-progress.jsx";
import { ReminderBanner, ReminderSettings, useBodyReminders } from "./body-reminders.jsx";
import { exerciseNames as names, setVolume } from "./stats-data.js";
import { entryCatalog, makeLayout, repTarget, slotOrder, workoutFor, workoutSummary } from "../training-flex.js";
import { ExtraExercise, FinishSheet, RoutineEditor } from "./routine-flex.jsx";
import { AccountGate } from "./account.jsx";

const dateFormat = new Intl.DateTimeFormat("es-CO", { dateStyle: "full" });
const volumeFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const toDate = day => new Date(day + "T12:00:00");
const dateKey = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, "0")).join("-");
const today = () => dateKey(new Date());
const weekday = day => (toDate(day).getDay() + 6) % 7;
const validDate = day => /^\d{4}-\d{2}-\d{2}$/.test(day) && dateKey(toDate(day)) === day;
const blankSession = { lifts: {}, cardio: null };
const tabsByHash = { "#historial": "history", "#estadisticas": "stats", "#cuerpo": "stats" };
const sectionFromHash = () => tabsByHash[location.hash] || "routine";

async function api(path, method = "GET", payload) {
  const options = payload === undefined ? { method } : {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
  };
  const result = await fetch("/api/" + path, options);
  if (result.status === 401) window.dispatchEvent(new Event("mi-entreno-unauthorized"));
  const data = await result.json();
  if (!result.ok) throw new Error(data.error || "No se pudo completar la operación.");
  return data;
}

function previousSets(sessions, date, id) {
  for (const day of Object.keys(sessions).filter(key => key < date).sort().reverse()) {
    const sets = sessions[day].lifts[id];
    if (sets?.some(set => set?.done)) return sets.map(set => set?.done ? set : null);
  }
  return [];
}

function describeSet(set) {
  return set.kg === null ? `${set.reps} reps` : `${set.kg} kg × ${set.reps}`;
}

function SeriesRow({ position, number, exercise, saved, previous, isNext, onSave, onUndo, onRemove }) {
  const repsId = `${exercise.id}-reps-${position}`;
  const kgId = `${exercise.id}-kg-${position}`;
  const [draft, setDraft] = useState({
    kg: undefined,
    reps: saved?.reps ?? exercise.reps ?? 10
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const completed = Boolean(saved?.done);
  const weightInput = draft.kg ?? (saved ? saved.kg : previous?.kg) ?? "";

  function values(done) {
    const weight = weightInput === "" ? null : Number(weightInput);
    const reps = Number(draft.reps);
    if (weight !== null && (!Number.isFinite(weight) || weight < 0 || weight > 9999)) throw new Error("Introduce un peso válido.");
    if (!Number.isInteger(reps) || reps < 1 || reps > 999) throw new Error("Introduce entre 1 y 999 repeticiones.");
    return { kg: weight, reps, done };
  }

  async function save(done, notify) {
    if (saving.current) return;
    let payload;
    try { payload = values(done); } catch (problem) { setError(problem.message); return; }
    if (!notify && (!completed || (saved.kg === payload.kg && saved.reps === payload.reps))) return;
    if (notify && done) prepareChime();
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(exercise, position, payload, notify, saved);
      if (notify) navigator.vibrate?.(24);
    } catch (problem) {
      setError(problem.message || "No se guardó. Toca para reintentar.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function blur(event) {
    if (event.relatedTarget?.closest("button")) return;
    if (completed) void save(true, false);
  }

  return <div className="series-entry">
    <div className={`series ${onRemove ? "editable-series" : ""} ${completed ? "checked" : isNext ? "next-series" : ""}`}>
      <span className="ordinal">{number}</span>
      <label className="sr" htmlFor={kgId}>Peso en kg, serie {number} de {exercise.name}</label>
      <input id={kgId} type="number" min="0" max="9999" step="any" inputMode="decimal" placeholder="—"
        value={weightInput} disabled={busy} onChange={e => setDraft({ ...draft, kg: e.target.value })} onBlur={blur}/>
      <label className="sr" htmlFor={repsId}>Repeticiones, serie {number} de {exercise.name}</label>
      <input id={repsId} type="number" min="1" max="999" step="1" inputMode="numeric"
        value={draft.reps} disabled={busy} onChange={e => setDraft({ ...draft, reps: e.target.value })} onBlur={blur}/>
      <button className="series-check" type="button" aria-pressed={completed} disabled={busy}
        aria-label={`${completed ? "Desmarcar" : "Completar"} serie ${number} de ${exercise.name}`}
        onClick={() => completed ? onUndo(exercise, position, saved).catch(problem => setError(problem.message)) : void save(true, true)}>
        <span aria-hidden="true">{busy ? "…" : completed ? "✓" : "○"}</span>
      </button>
      {onRemove && <button type="button" className="remove-series" disabled={busy} aria-label={`Quitar serie ${number} de ${exercise.name}`}
        onClick={() => onRemove(position, completed)}>×</button>}
    </div>
    {error && <div className="field-error" role="alert">{error}</div>}
  </div>;
}

function ExerciseCard({ item, sets, last, open, toggle, next, onSave, onUndo, onAdd, onRemove }) {
  const slots = slotOrder(item);
  const count = slots.filter(slot => sets[slot]?.done).length;
  return <section className="exercise">
    <button className="exercise-toggle" aria-expanded={open} onClick={toggle} type="button">
      <span className="exercise-copy"><strong>{item.name}</strong><small>{slots.length} × {repTarget(item)}{item.side ? ` · ${item.side}` : ""}</small></span>
      <span className={`count ${count === slots.length ? "all-done" : ""}`} aria-label={`${count} de ${slots.length} series`}>{count}<span> / </span>{slots.length}</span>
      <i className={`chevron ${open ? "open" : ""}`} aria-hidden="true"></i>
    </button>
    {open && <div className="exercise-body">
      {last.length > 0 && <p className="last"><strong>Última vez</strong> {last.filter(Boolean).map(describeSet).join(" · ")}</p>}
      {item.id === "deadlift" && <p className="hint">Usa 6–8 repeticiones si se deteriora la técnica.</p>}
      {item.id === "bulgarian-split-squat" && <p className="hint">Si te resulta incómodo, hazlo con apoyo o cámbialo por prensa unilateral. Si el hip thrust pierde calidad por fatiga, puedes hacerlo justo después de las búlgaras.</p>}
      {item.id === "diagonal-cable-kickback" && <p className="hint">Mantén la pelvis estable y evita compensar con la zona lumbar.</p>}
      {item.id === "wide-grip-seated-row" && <p className="hint">Mantén los codos moderadamente abiertos, sin forzar los hombros.</p>}
      <div className={`series columns ${onRemove ? "editable-series" : ""}`} aria-hidden="true"><span>Serie</span><span>kg</span><span>Reps</span><span>Hecha</span></div>
      {slots.map((position, index) => <SeriesRow key={position} exercise={item} position={position} number={index + 1}
        saved={sets[position]} previous={last[position]} isNext={next?.id === item.id && next.position === position}
        onSave={onSave} onUndo={onUndo} onRemove={onRemove}/>)}
      {onAdd && slots.length < 50 && (item.nextSlot ?? item.sets) < 1000 &&
        <button type="button" className="add-series" onClick={onAdd}>+ Añadir serie</button>}
    </div>}
  </section>;
}

function Cardio({ plan, entry, onSave }) {
  const [minutes, setMinutes] = useState(entry?.minutes ?? plan[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <section className="cardio">
    <h2>Cardio</h2><p>{plan[1]}</p>
    <form onSubmit={async event => {
      event.preventDefault();
      setBusy(true);
      setError("");
      try { await onSave({ minutes: Number(minutes), done: true }); }
      catch (problem) { setError(problem.message); }
      finally { setBusy(false); }
    }}>
      <label><span>Minutos</span><input type="number" inputMode="numeric" min="1" max="1440" required
        value={minutes} onChange={event => setMinutes(event.target.value)}/></label>
      <button className="secondary" disabled={busy}>{entry?.done ? "Actualizar cardio" : "Registrar cardio"}</button>
    </form>
    {entry?.done && <p className="saved">✓ {entry.minutes} min registrados</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
  </section>;
}

function RestControls({ rest, now, adjust, dismiss, undo, edit }) {
  const remaining = Math.max(0, rest.end - now);
  const late = remaining <= 5000 && remaining > 0;
  if (!remaining) return null;
  return <section className={`rest-bar ${late ? "late" : ""}`} aria-label="Cronómetro de descanso">
    <div className="rest-content">
      <button className="rest-dial" type="button" aria-label="Ajustes del cronómetro de descanso" onClick={edit}>
        <span>Descanso</span><strong role="timer">{formatTime(remaining, true)}</strong>
      </button>
      <div className="rest-adjust"><button onClick={() => adjust(-15)} type="button" aria-label="Quitar 15 segundos">−15 s</button>
        <button onClick={() => adjust(15)} type="button" aria-label="Añadir 15 segundos">+15 s</button></div>
      <button className="skip" type="button" onClick={dismiss}>Saltar</button>
    </div>
    {undo && <button className="undo" onClick={undo} type="button">Deshacer serie</button>}
    <progress aria-label="Descanso restante" value={remaining} max={rest.duration}/>
  </section>;
}

function History({ sessions, clocks, catalog, openDay, loadBackup, logout }) {
  const [notice, setNotice] = useState("");
  const backupDialog = useRef(null);
  const records = Object.entries(sessions).filter(([, session]) =>
    session.completion || session.cardio?.done || Object.values(session.lifts).some(sets => sets.some(set => set?.done)))
    .sort(([a], [b]) => b.localeCompare(a));
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, sessions }, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `mi-entreno-${today()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="history">
    <header className="history-heading"><h1>Historial</h1>
      <button className="secondary history-settings" aria-label="Ajustes del historial" type="button"
        onClick={() => backupDialog.current.showModal()}><span aria-hidden="true">⚙</span></button>
    </header>
    {records.length === 0 && <p className="hint">Tus series y sesiones de cardio aparecerán aquí.</p>}
    {records.map(([date, session]) => {
      const plan = workoutFor(date, session);
      const planned = plan.exercises.reduce((total, item) => total + slotOrder(item).length, 0);
      const completed = plan.exercises.reduce((total, item) =>
        total + slotOrder(item).filter(slot => session.lifts[item.id]?.[slot]?.done).length, 0);
      const volume = Object.values(session.lifts).flat().reduce((total, set) => total + setVolume(set), 0);
      const clock = clocks[date];
      const duration = session.completion?.duration_ms ?? (clock?.finish && elapsed(clock, clock.finish));
      const metrics = [
        duration > 0 ? `${Math.max(1, Math.round(duration / 60000))} min`
          : session.cardio?.done ? `${session.cardio.minutes} min de cardio` : "",
        planned > 0 ? `${completed}/${planned} series` : "",
        volume > 0 ? `${volumeFormat.format(volume)} kg` : ""
      ].filter(Boolean);
      return <details key={date} className="exercise">
      <summary><strong>{plan.title}</strong><br/><span className="hint">{dateFormat.format(toDate(date))}</span>
        {metrics.length > 0 && <span className="history-metrics">{metrics.join(" · ")}</span>}
      </summary>
      <div className="exercise-body">
        {Object.entries(session.lifts).map(([id, sets]) => {
          const done = sets.filter(set => set?.done);
          return done.length ? <p key={id}><strong>{catalog[id] || names[id]}</strong><br/>{done.map(describeSet).join(" · ")}</p> : null;
        })}
        {session.cardio?.done && <p>Cardio · {session.cardio.minutes} min</p>}
        <button className="secondary" type="button" onClick={() => openDay(date)}>Editar sesión</button>
      </div>
    </details>})}
    <dialog className="scrim" ref={backupDialog} aria-labelledby="backup-title">
    <section className="rest-settings">
      <div className="history-heading"><h2 id="backup-title">{logout ? "Ajustes" : "Copia de seguridad"}</h2>
        <button className="secondary" type="button" onClick={() => backupDialog.current.close()}>Cerrar</button></div>
      <p>Tu diario se guarda en la base de datos de este dispositivo.</p>
      <div className="backup-actions">
        <button className="secondary" onClick={download} type="button">Descargar copia</button>
        <label className="secondary upload">Importar copia<input className="sr" type="file" accept=".json,application/json" onChange={async event => {
          const file = event.target.files[0];
          event.target.value = "";
          if (!file) return;
          setNotice("Importando…");
          try { await loadBackup(JSON.parse(await file.text())); setNotice("Copia importada."); }
          catch (problem) { setNotice(problem.message); }
        }}/></label>
      </div>
      {logout && <button className="secondary" type="button" onClick={() => logout().catch(() => setNotice("No se pudo cerrar la sesión. Inténtalo de nuevo."))}>Cerrar sesión</button>}
      <p role="status">{notice}</p>
    </section></dialog>
  </section>;
}

function App({ logout }) {
  const [sessions, setSessions] = useState({});
  const [templates, setTemplates] = useState({});
  const [flexError, setFlexError] = useState("");
  const [finishPreview, setFinishPreview] = useState(null);
  const [finishError, setFinishError] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [selectedDate, setSelectedDate] = useState(null);
  const [tab, setTab] = useState(sectionFromHash);
  const [statsView, setStatsView] = useState(location.hash === "#cuerpo" ? "body" : "training");
  const [open, setOpen] = useState(null);
  const [editingHistory, setEditingHistory] = useState(false);
  const [timing, setTiming] = useState(readTiming);
  const [now, setNow] = useState(Date.now);
  const [undo, setUndo] = useState(null);
  const [notice, setNotice] = useState("");
  const [restEdit, setRestEdit] = useState(false);
  const [sound, setSound] = useState(() => timing.sound !== false);
  const [keyboard, setKeyboard] = useState(false);
  const chimes = useRef(new Set());
  const dialog = useRef(null);
  const dateDialog = useRef(null);
  const templateDialog = useRef(null);
  const extraDialog = useRef(null);
  const finishDialog = useRef(null);
  const layouts = useRef({});
  const queue = useRef(Promise.resolve());

  const deviceDay = today();
  const body = useBodyMeasurements(api);
  const reminders = useBodyReminders({ request: api, measurements: body.measurements, today: deviceDay,
    now, ready: body.status === "ready" });
  const registerBody = useRef(null);
  const configureReminders = useRef(null);
  const openBody = () => registerBody.current?.showModal();
  const date = selectedDate ?? deviceDay;
  const current = sessions[date] || blankSession;
  const dayTemplate = templates[weekday(date)] ?? week[weekday(date)].exercises;
  const plan = workoutFor(date, current, Object.keys(current.lifts).length || current.cardio?.done ? {} : templates);
  const catalog = useMemo(() => entryCatalog(sessions, templates), [sessions, templates]);
  const completedAt = current.completion ? Date.parse(current.completion.finished_at) : 0;
  const clock = timing.days[date] || (completedAt
    ? { start: completedAt - current.completion.duration_ms, finish: completedAt, rest: null } : emptyClock);
  const rest = clock.rest;
  const live = date === deviceDay;
  const canTrain = Boolean(plan.exercises.length || plan.cardio);
  const isTraining = Boolean(clock.start && !clock.finish);
  const restRemaining = rest ? Math.max(0, rest.end - now) : 0;
  const allSets = plan.exercises.flatMap(item => slotOrder(item).map(position =>
    ({ id: item.id, position, done: Boolean(current.lifts[item.id]?.[position]?.done) })));
  const count = allSets.filter(set => set.done).length;
  const next = allSets.find(set => !set.done);
  const openId = open === null ? (next?.id ?? plan.exercises[0]?.id) : open;

  async function load() {
    setLoadError("");
    try {
      const data = await api("sessions");
      setSessions(data.sessions);
      setTemplates(data.templates || {});
      layouts.current = Object.fromEntries(Object.entries(data.sessions).flatMap(([day, item]) => item.layout ? [[day, item.layout]] : []));
      setLoaded(true);
    }
    catch { setLoadError("No se pudo conectar con tu servidor local."); }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => { writeTiming(timing); }, [timing]);
  useEffect(() => { setOpen(null); }, [date]);
  useEffect(() => {
    const repaint = () => setNow(Date.now());
    const hash = () => {
      setTab(sectionFromHash());
      if (location.hash === "#cuerpo") setStatsView("body");
      window.scrollTo(0, 0);
    };
    const viewport = window.visualViewport;
    const resize = () => setKeyboard(Boolean(viewport && window.innerHeight - viewport.height > 150));
    const ticker = setInterval(repaint, 200);
    document.addEventListener("visibilitychange", repaint);
    window.addEventListener("hashchange", hash);
    viewport?.addEventListener("resize", resize);
    return () => {
      clearInterval(ticker);
      document.removeEventListener("visibilitychange", repaint);
      window.removeEventListener("hashchange", hash);
      viewport?.removeEventListener("resize", resize);
    };
  }, []);
  useEffect(() => {
    if (!rest || now < rest.end || chimes.current.has(rest.id)) return;
    chimes.current.add(rest.id);
    setNotice("Terminó el descanso. Lista para la siguiente serie.");
    if (sound) chime();
  }, [now, rest, sound]);
  useEffect(() => {
    const node = dialog.current;
    if (!restEdit || !node) return;
    node.showModal();
    return () => { if (node.open) node.close(); };
  }, [restEdit]);

  function updateClock(day, edit) {
    setTiming(state => ({ ...state, days: { ...state.days, [day]: edit(state.days[day] || emptyClock) } }));
    setNow(Date.now());
  }
  function navigate(day, fromHistory = false) {
    setSelectedDate(day === today() ? null : day);
    setEditingHistory(fromHistory);
    setOpen(null);
    setRestEdit(false);
    setFlexError("");
    setTab("routine");
    location.hash = "rutina";
    window.scrollTo(0, 0);
  }
  function chooseDate(day, fromHistory = false) {
    dateDialog.current?.close();
    navigate(day, fromHistory);
  }
  function pick(index) {
    const value = toDate(date);
    value.setDate(value.getDate() + index - weekday(date));
    const day = dateKey(value);
    chooseDate(day, day < deviceDay);
  }
  function enqueue(task) {
    const result = queue.current.then(task);
    queue.current = result.catch(() => {});
    return result;
  }
  async function storeLayout(day, layout, previous) {
    const data = await api(`session-layouts/${day}`, "PUT", { layout, previous });
    layouts.current[day] = data.layout;
    setSessions(all => {
      const session = all[day] || blankSession;
      const lifts = {};
      for (const item of data.layout.exercises) {
        const sets = session.lifts[item.id];
        if (sets) lifts[item.id] = sets.map((set, slot) => item.slots.includes(slot) ? set : null);
      }
      return { ...all, [day]: { ...session, lifts, layout: data.layout } };
    });
    return data.layout;
  }
  function ensureLayout(day, exercises) {
    return layouts.current[day] ?? storeLayout(day, makeLayout(exercises), null);
  }
  function changeLayout(edit) {
    const day = date;
    return enqueue(async () => {
      const prior = layouts.current[day] ?? null;
      const active = prior || makeLayout(plan.exercises);
      const layout = edit(active);
      if (layout !== active) await storeLayout(day, layout, prior);
    });
  }
  function changeSeries(item, remove = null) {
    setFlexError("");
    void changeLayout(active => {
      const exercise = active.exercises.find(current => current.id === item.id);
      if (!exercise || (remove === null && (exercise.slots.length >= 50 || exercise.nextSlot >= 1000))) return active;
      const updated = remove === null ? { ...exercise, slots: [...exercise.slots, exercise.nextSlot], nextSlot: exercise.nextSlot + 1 }
        : { ...exercise, slots: exercise.slots.filter(slot => slot !== remove) };
      return { exercises: active.exercises.map(current => current.id === item.id ? updated : current) };
    }).then(() => {
      if (remove !== null) updateClock(date, state => state.rest?.exercise === item.id && state.rest.position === remove
        ? { ...state, rest: null } : state);
    }).catch(problem => setFlexError(problem.message));
  }
  async function saveTemplate(exercises) {
    const index = weekday(date);
    const normalized = exercises.map(matchExercise);
    if (new Set(normalized.map(item => item.id)).size !== normalized.length) throw new Error("Un ejercicio solo puede aparecer una vez en la plantilla.");
    const { exercises: saved } = await api(`routine-templates/${index}`, "PUT", { exercises: normalized });
    setTemplates(current => ({ ...current, [index]: saved }));
  }
  function matchExercise(item) {
    const sameName = Object.entries(catalog).find(([, name]) =>
      name.localeCompare(item.name, "es-CO", { sensitivity: "base" }) === 0);
    return sameName ? { ...item, id: sameName[0], name: sameName[1] } : item;
  }
  function saveExtra(item) {
    const exercise = matchExercise(item);
    return changeLayout(active => {
      if (active.exercises.length >= 32) throw new Error("Esta sesión admite hasta 32 ejercicios.");
      if (active.exercises.some(item => item.id === exercise.id)) throw new Error("Ese ejercicio ya está en la sesión. Puedes añadirle series.");
      return { exercises: [...active.exercises, ...makeLayout([exercise]).exercises] };
    }).then(() => setOpen(exercise.id));
  }
  async function start() {
    prepareChime();
    setFlexError("");
    try {
      await enqueue(() => ensureLayout(date, plan.exercises));
      setEditingHistory(false);
      const stamp = Date.now();
      updateClock(date, state => ({ ...state, start: stamp - elapsed(state.start ? state : clock, stamp), finish: null }));
    } catch (problem) { setFlexError(problem.message); }
  }
  function startManualRest() {
    const item = plan.exercises.find(exercise => exercise.id === (openId || next?.id)) || plan.exercises[0];
    if (!item) return;
    prepareChime();
    const stamp = Date.now();
    const duration = (timing.preferences[item.id] ?? defaultRest) * 1000;
    setEditingHistory(false);
    updateClock(date, state => ({
      ...state,
      start: state.finish ? stamp - elapsed(state, stamp) : state.start || stamp,
      finish: null,
      rest: { id: `manual-${stamp}`, exercise: item.id, end: stamp + duration, duration }
    }));
    setUndo(null);
  }
  function finish() {
    setFinishError("");
    setFinishPreview({ date, duration: elapsed(clock, Date.now()) });
    finishDialog.current.showModal();
  }
  async function confirmFinish() {
    if (finishing || !finishPreview) return;
    setFinishing(true);
    setFinishError("");
    const { date: day, duration } = finishPreview;
    try {
      const { completion } = await enqueue(() => api(`session-completions/${day}`, "PUT", { duration_ms: duration }));
      setSessions(all => ({ ...all, [day]: { ...(all[day] || blankSession), completion } }));
      updateClock(day, state => ({ ...state, finish: state.start ? state.start + duration : Date.parse(completion.finished_at), rest: null }));
      setUndo(null);
      finishDialog.current.close();
      setNotice("Sesión terminada. Tu registro quedó guardado.");
    } catch (problem) { setFinishError(problem.message); }
    finally { setFinishing(false); }
  }
  async function saveSet(item, position, value, notify, previous) {
    const day = date;
    await enqueue(async () => {
      await ensureLayout(day, plan.exercises);
      await api(`sessions/${day}/sets/${item.id}/${position}`, "PUT", value);
    });
    setSessions(all => {
      const session = all[day] || blankSession;
      const sets = [...(session.lifts[item.id] || [])];
      sets[position] = value;
      return { ...all, [day]: { ...session, lifts: { ...session.lifts, [item.id]: sets } } };
    });
    if (!notify || (editingHistory && !isTraining) || clock.finish || !value.done) return;
    const stamp = Date.now();
    const id = `${item.id}-${position}-${stamp}`;
    const duration = (timing.preferences[item.id] ?? defaultRest) * 1000;
    updateClock(day, state => state.finish ? state : {
      ...state, start: state.start || stamp, rest: { id, exercise: item.id, position, end: stamp + duration, duration }
    });
    setUndo({ day, item, position, value: { ...(previous || value), done: false }, expires: stamp + 5000, id });
    setNotice("Serie guardada. Descanso iniciado.");
  }
  async function uncheck(item, position, value) {
    await saveSet(item, position, { ...value, done: false }, false);
    updateClock(date, state => state.rest?.exercise === item.id && state.rest.position === position ? { ...state, rest: null } : state);
    setNotice("Serie desmarcada.");
  }
  async function undoSeries() {
    if (!undo || undo.day !== date) return;
    try { await uncheck(undo.item, undo.position, undo.value); setUndo(null); }
    catch (problem) { setNotice(problem.message); }
  }
  function adjust(seconds) {
    updateClock(date, state => state.rest ? { ...state, rest: adjustRest(state.rest, seconds, Date.now()) } : state);
  }
  async function cardio(value) {
    await enqueue(async () => {
      await ensureLayout(date, plan.exercises);
      await api(`sessions/${date}/cardio`, "PUT", value);
    });
    setSessions(all => ({ ...all, [date]: { ...(all[date] || blankSession), cardio: value } }));
  }

  return <div className={`app ${tab === "routine" ? "routine-mode" : tab === "stats" ? "stats-mode" : "history-mode"} ${keyboard ? "keyboard-open" : ""}`}>
    {tab === "routine" && <header className="session-head">
      <time dateTime={date} className="training-date">{plan.day} <span>·</span> {date.slice(8)} / {date.slice(5, 7)}</time>
      <div className={`run-time ${isTraining ? "is-live" : ""}`} aria-label="Cronómetro de entrenamiento">
        <strong role="timer">{formatTime(elapsed(clock, now))}</strong><i aria-hidden="true"/>
        <span>{isTraining ? "En curso" : clock.finish ? "Finalizada" : editingHistory ? "Historial" : "Lista"}</span>
      </div>
    </header>}
    <main className="content">
      {!loaded && <div className="cardio"><p role="status">{loadError || "Cargando tu diario…"}</p>
        {loadError && <button className="secondary" onClick={load} type="button">Reintentar</button>}</div>}
      {loaded && tab === "history" && <History sessions={sessions} clocks={timing.days} catalog={catalog} logout={logout} openDay={day => navigate(day, true)}
        loadBackup={async backup => { await api("backups", "POST", backup); await load(); }}/>}
      {loaded && tab === "stats" && <>
        <div className="stats-segments" role="group" aria-label="Tipo de estadísticas">
          <button type="button" aria-pressed={statsView === "training"} onClick={() => setStatsView("training")}>Entrenamiento</button>
          <button type="button" aria-pressed={statsView === "body"} onClick={() => setStatsView("body")}>Cuerpo</button>
        </div>
        {statsView === "body" ? <>
          <ReminderBanner schedules={reminders.schedules} onRegister={openBody}/>
          <BodyProgress today={deviceDay} controller={body} onRegister={openBody}
            onSettings={() => configureReminders.current?.showModal()}/>
        </>
          : <Statistics sessions={sessions} clocks={timing.days} catalog={catalog} today={deviceDay} openDay={day => navigate(day, true)}/>}
      </>}
      {loaded && tab === "routine" && <>
        <ReminderBanner schedules={reminders.schedules} onRegister={openBody}/>
        <div className="routine-hero">
          <h1>{plan.title}</h1>
          {allSets.length > 0 && <div className="hero-progress"><strong>{String(count).padStart(2, "0")}<span> / {String(allSets.length).padStart(2, "0")}</span></strong><span>Series</span></div>}
        </div>
        {allSets.length > 0 && <progress className="session-progress" value={count} max={allSets.length} aria-label="Series completadas"/>}
        <div className="workout-meta">
          <h2>{allSets.length > 0 ? "Ejercicios" : plan.cardio ? "Cardio" : "Día libre"}</h2>
          {isTraining && plan.exercises.length > 0 && !restRemaining && <button className="text-button manual-rest" onClick={startManualRest} type="button">Descanso</button>}
          <button className="text-button change-day" type="button" aria-haspopup="dialog"
            onClick={() => dateDialog.current.showModal()}><span className="calendar-symbol" aria-hidden="true"/>Cambiar día</button>
          <button type="button" className="text-button edit-routine" aria-haspopup="dialog" onClick={() => templateDialog.current.showModal()}>Editar rutina</button>
        </div>
        {flexError && <p className="body-error" role="alert">{flexError}</p>}
        {canTrain && !isTraining &&
          <button type="button" className="primary start" onClick={start}>{clock.finish ? "Reanudar sesión" : "Iniciar entrenamiento"}</button>}
        {!canTrain && <p className="rest-day hint">Selecciona un día de entrenamiento para usar los cronómetros.</p>}
        <div className="exercises" key={`exercises-${date}`}>{plan.exercises.map(item => <ExerciseCard key={item.id} item={item}
          sets={current.lifts[item.id] || []} last={previousSets(sessions, date, item.id)}
          open={openId === item.id} toggle={() => setOpen(openId === item.id ? "" : item.id)}
          next={next} onSave={saveSet} onUndo={uncheck}
          onAdd={isTraining ? () => changeSeries(item) : null}
          onRemove={isTraining ? (slot, done) => {
            if (!done || window.confirm("¿Quitar esta serie completada del entrenamiento?")) changeSeries(item, slot);
          } : null}/>)}</div>
        {isTraining && <button type="button" className="add-series extra-exercise" aria-haspopup="dialog"
          onClick={() => extraDialog.current.showModal()}>+ Ejercicio extra</button>}
        {plan.cardio && <Cardio key={`cardio-${date}`} plan={plan.cardio} entry={current.cardio} onSave={cardio}/>}
        {isTraining && <button className="primary finish" type="button" onClick={finish}>Terminar sesión <span aria-hidden="true">✓</span></button>}
        <dialog className="scrim day-dialog" ref={dateDialog} aria-labelledby="date-title">
          <section className="rest-settings">
            <div className="history-heading">
              <h2 id="date-title">Elegir día</h2>
              <button className="secondary" type="button" onClick={() => dateDialog.current.close()}>Cerrar</button>
            </div>
            <div className="week" aria-label="Días de la semana">{week.map((item, index) => <button key={item.day} type="button"
              aria-label={item.day} aria-pressed={weekday(date) === index} onClick={() => pick(index)}>{"LMXJVSD"[index]}</button>)}</div>
            <label className="dialog-date">Fecha del registro
              <input type="date" value={date} onChange={event => {
                const day = event.target.value;
                if (validDate(day)) chooseDate(day, day < deviceDay);
              }}/>
            </label>
            <button type="button" className="primary today-cta" onClick={() => chooseDate(today())}>Volver a hoy</button>
          </section>
        </dialog>
      </>}
      <p className="sr" role="status">{notice}</p>
      <p className="sr" role="status">{body.notice}</p>
    </main>
    {loaded && tab === "routine" && <>
      <RoutineEditor key={date + JSON.stringify(dayTemplate)} dialog={templateDialog} title={plan.title} exercises={dayTemplate} onSave={saveTemplate}/>
      <ExtraExercise key={date} dialog={extraDialog} onSave={saveExtra}/>
      <FinishSheet dialog={finishDialog} title={plan.title} dateLabel={dateFormat.format(toDate(date))}
        summary={finishPreview && workoutSummary(finishPreview.date, sessions, plan, finishPreview.duration)}
        formatTime={formatTime} onFinish={confirmFinish} busy={finishing} error={finishError}/>
    </>}
    <MeasurementSheet dialog={registerBody} latest={body.latest} today={deviceDay} onSave={body.save}/>
    <ReminderSettings dialog={configureReminders} controller={reminders} today={deviceDay}/>
    <div className="bottom">
      {tab === "routine" && rest && <RestControls rest={rest} now={now} adjust={adjust}
        dismiss={() => updateClock(date, state => ({ ...state, rest: null }))}
        undo={undo?.id === rest.id && now < undo.expires ? undoSeries : null} edit={() => setRestEdit(true)}/>}
      <nav className="tabs" aria-label="Navegación principal">
        <a aria-current={tab === "routine" ? "page" : undefined} href="#rutina"
          onClick={() => navigate(today())}><span className="nav-symbol nav-training" aria-hidden="true"><i/></span>Rutina</a>
        <a aria-current={tab === "history" ? "page" : undefined} href="#historial"><span className="nav-symbol nav-history" aria-hidden="true"><i/></span>Historial</a>
        <a aria-current={tab === "stats" ? "page" : undefined} href="#estadisticas"><span className="nav-symbol nav-stats" aria-hidden="true"><i/><i/><i/></span>Estadísticas</a>
      </nav>
    </div>
    {restEdit && rest && tab === "routine" && <dialog ref={dialog} className="scrim" aria-label="Ajustes de descanso"
      onCancel={() => setRestEdit(false)}><section className="rest-settings">
      <h2>Descanso</h2><p>Duración para {names[rest.exercise]}.</p>
      <form onSubmit={event => {
        event.preventDefault();
        const seconds = Number(new FormData(event.currentTarget).get("seconds"));
        prepareChime();
        setTiming(state => {
          const dayClock = state.days[date];
          const duration = seconds * 1000;
          return { ...state, preferences: { ...state.preferences, [rest.exercise]: seconds },
            days: { ...state.days, [date]: { ...dayClock, rest: { ...rest, id: `${rest.id}-${Date.now()}`, end: Date.now() + duration, duration } } } };
        });
        setRestEdit(false);
      }}>
        <label>Segundos<input autoFocus name="seconds" type="number" min="15" max="900" required defaultValue={timing.preferences[rest.exercise] ?? defaultRest}/></label>
        <label className="sound"><input type="checkbox" checked={sound} onChange={event => {
          setSound(event.target.checked);
          const enabled = event.target.checked;
          setTiming(state => ({ ...state, sound: enabled }));
        }}/> Sonido y vibración</label>
        <div className="backup-actions"><button className="secondary" type="button" onClick={() => setRestEdit(false)}>Cerrar</button>
          <button className="primary">Guardar y reiniciar</button></div>
      </form>
    </section></dialog>}
  </div>;
}

registerEditorialFonts();
const accountEnabled = Boolean(document.querySelector('meta[name="mi-entreno-account"]'));
createRoot(document.getElementById("root")).render(accountEnabled ?
  <AccountGate>{logout => <App logout={logout}/>}</AccountGate> : <App/>);
