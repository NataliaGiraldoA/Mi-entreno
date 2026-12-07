import React, { useMemo, useRef, useState } from "react";
import { calendarCells, exerciseNames, moveMonth, overviewMetrics, recentWeeks, summarizeSessions } from "./stats-data.js";

const numbers = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const tonnes = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "full", timeZone: "UTC" });
const monthDate = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });
const date = day => new Date(day + "T00:00:00Z");
const kg = value => numbers.format(value) + " kg";
const volumeLabel = value => value >= 1000 ? tonnes.format(value / 1000) + " t" : kg(value);
const initialUpper = text => text.charAt(0).toLocaleUpperCase("es-CO") + text.slice(1);
const compactDate = day => shortDate.formatToParts(date(day)).filter(part => part.type === "day" || part.type === "month")
  .map(part => part.value.replace(/\.$/, "")).join(" ");

function Metric({ label, value, unit, accent = false }) {
  return <div className={accent ? "stats-metric metric-accent" : "stats-metric"}>
    <dt>{label}</dt><dd>{value}{unit && <small> {unit}</small>}</dd>
  </div>;
}

function Overview({ metrics, volume }) {
  const hours = Math.floor(metrics.minutes / 60);
  const mins = metrics.minutes % 60;
  const [mass, unit] = volumeLabel(volume).split(" ");
  return <dl className="stats-overview" aria-label="Resumen de estadísticas">
    <Metric label="Racha actual" value={metrics.streak} unit={metrics.streak === 1 ? "día" : "días"}/>
    <Metric label="Entrenos este mes" value={metrics.workouts}/>
    <Metric label="Volumen semanal" value={mass} unit={unit} accent/>
    <Metric label="Tiempo total" value={hours ? hours + "h " + String(mins).padStart(2, "0") : mins} unit="m"/>
  </dl>;
}

function WeeklyVolume({ weeks }) {
  const [selected, select] = useState(null);
  const active = weeks.find(week => week.start === selected) || weeks.at(-1);
  const max = Math.max(1, ...weeks.map(week => week.kg));
  return <section className="stats-section" aria-labelledby="volume-title">
    <header className="stats-section-head">
      <div><h2 id="volume-title">Volumen semanal</h2><p>Últimas {weeks.length} semanas</p></div>
      <div className="stats-readout" aria-live="polite"><strong>{volumeLabel(active.kg)}</strong><span>{compactDate(active.start)} – {compactDate(active.end)}</span></div>
    </header>
    <div className="volume-chart" role="group" aria-label="Seleccionar semana">
      {weeks.map((week, index) => {
        const height = week.kg ? Math.max(4, 104 * week.kg / max) : 2;
        const top = 114 - height;
        const radius = Math.min(4, height / 2);
        return <button type="button" key={week.start} className="volume-column"
          data-current={index === weeks.length - 1 || undefined} aria-pressed={active.start === week.start}
          aria-label={"Semana del " + compactDate(week.start) + ", " + kg(week.kg)} onClick={() => select(week.start)}>
          <svg viewBox="0 0 32 114" preserveAspectRatio="none" aria-hidden="true">
            <path d={"M 9 114 V " + (top + radius) + " Q 9 " + top + " " + (9 + radius) + " " + top +
              " H " + (23 - radius) + " Q 23 " + top + " 23 " + (top + radius) + " V 114 Z"}/>
          </svg>
          <time dateTime={week.start}>{compactDate(week.start)}</time>
        </button>;
      })}
    </div>
    <p className="stats-caption">Kg × repeticiones de las series completadas.</p>
  </section>;
}

function Trend({ points, selected, onSelect }) {
  const full = points.length > 0;
  const series = full ? points.map(point => point.kg) : [16, 19, 17, 24, 22, 27, 30, 28, 35];
  const low = Math.min(...series);
  const high = Math.max(...series);
  const pad = Math.max((high - low) * .2, high * .06, 1);
  const coords = series.map((kg, index) => [
    series.length === 1 ? 160 : 9 + index * 302 / (series.length - 1),
    113 - (kg - low + pad) * 93 / (high - low + 2 * pad)
  ]);
  const line = coords.map(([x, y], index) => (index ? "L " : "M ") + x + " " + y).join(" ");
  const area = line + " L " + coords.at(-1)[0] + " 116 L " + coords[0][0] + " 116 Z";
  const marker = full ? coords[selected] : null;
  return <div className={"trend-stage" + (full ? "" : " trend-empty")}>
    <svg viewBox="0 0 320 125" preserveAspectRatio="none" aria-hidden="true"
      onClick={full ? event => {
        const box = event.currentTarget.getBoundingClientRect();
        const unit = ((event.clientX - box.left) / box.width * 320 - 9) / 302;
        onSelect(Math.max(0, Math.min(points.length - 1, Math.round(unit * (points.length - 1)))));
      } : undefined}>
      <defs><linearGradient id="milift-area" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
        <stop offset="0%" stopColor="#8b5cf6" stopOpacity=".24"/><stop offset="100%" stopColor="#8b5cf6" stopOpacity="0"/>
      </linearGradient></defs>
      <path className="trend-grid" d="M 0 28 H 320 M 0 70 H 320 M 0 116 H 320"/>
      {coords.length > 1 && <path d={area} fill="url(#milift-area)"/>}
      <path className="trend-line" d={line}/>
      {marker && <circle className="trend-marker" cx={marker[0]} cy={marker[1]} r="4"/>}
    </svg>
    {!full && <p>Tu progreso empieza con una serie.</p>}
  </div>;
}

function ExerciseProgress({ exercises, catalog }) {
  const picker = useRef(null);
  const choices = Object.keys(catalog);
  const [exercise, choose] = useState(() => choices.find(id => exercises[id]?.points.length) || choices[0]);
  const [selected, select] = useState(null);
  const points = exercises[exercise]?.points.slice(-10) || [];
  const index = selected ?? points.length - 1;
  const active = points[index];
  return <section className="stats-section" aria-labelledby="trend-title">
    <header className="stats-section-head"><h2 id="trend-title">Progreso por ejercicio</h2></header>
    <button type="button" className="stats-picker" aria-haspopup="dialog" onClick={() => picker.current.showModal()}>
      <span>{catalog[exercise]}</span><i aria-hidden="true"/>
    </button>
    {active && <div className="trend-reading"><strong>{kg(active.kg)}</strong>
      <span>{active.reps} reps · {compactDate(active.date)}</span></div>}
    <Trend points={points} selected={index} onSelect={select}/>
    {points.length > 0 && <div className="trend-dates"><time>{compactDate(points[0].date)}</time>
      {points.length > 1 && <time>{compactDate(points.at(-1).date)}</time>}</div>}
    {points.length > 0 && <details className="trend-details"><summary>Ver registros</summary>
      {points.map((point, i) => <button type="button" key={point.date} aria-pressed={index === i} onClick={() => select(i)}>
        <time>{compactDate(point.date)}</time><strong>{kg(point.kg)} × {point.reps}</strong>
      </button>)}
    </details>}
    <dialog ref={picker} className="scrim" aria-labelledby="exercise-picker-title">
      <section className="stats-sheet">
        <header><h2 id="exercise-picker-title">Elegir ejercicio</h2>
          <button type="button" onClick={() => picker.current.close()}>Cerrar</button></header>
        <div className="stats-options">{choices.map(id => <button type="button" key={id}
          aria-pressed={id === exercise} onClick={() => {choose(id); select(null); picker.current.close();}}>
          <span>{catalog[id]}</span><span>{id === exercise ? "✓" : exercises[id]?.points.length || ""}</span>
        </button>)}</div>
      </section>
    </dialog>
  </section>;
}

function Calendar({ days, today, openDay }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, select] = useState(today);
  const activity = days[selected];
  const details = activity ? [
    activity.sets ? activity.sets + (activity.sets === 1 ? " serie" : " series") : "",
    activity.cardio ? activity.cardio + " min de cardio" : ""
  ].filter(Boolean).join(" · ") : "Sin actividad registrada";

  function changeMonth(offset) {
    const next = moveMonth(month, offset);
    setMonth(next);
    select(next === today.slice(0, 7) ? today : next + "-01");
  }

  return <section className="stats-section" aria-labelledby="calendar-title">
    <header className="stats-section-head"><h2 id="calendar-title">Calendario</h2></header>
    <div className="stats-month"><strong>{initialUpper(monthDate.format(date(month + "-01")))}</strong><div>
      <button type="button" aria-label="Mes anterior" onClick={() => changeMonth(-1)}>‹</button>
      <button type="button" aria-label="Mes siguiente" onClick={() => changeMonth(1)}>›</button>
    </div></div>
    <div className="stats-calendar" role="group" aria-label="Días del mes">
      {["L", "M", "X", "J", "V", "S", "D"].map(letter => <span className="stats-weekday" key={letter}>{letter}</span>)}
      {calendarCells(month).map((day, index) => {
        if (!day) return <span aria-hidden="true" key={"empty-" + index}/>;
        const item = days[day];
        const label = initialUpper(fullDate.format(date(day))) + (item ? ", con actividad" : ", sin actividad");
        return <button key={day} type="button" aria-label={label}
          aria-current={day === today ? "date" : undefined} aria-pressed={selected === day}
          data-weights={Boolean(item?.sets) || undefined} data-cardio={Boolean(item?.cardio) || undefined} onClick={() => select(day)}>
          <span>{Number(day.slice(-2))}</span>
        </button>;
      })}
    </div>
    <div className="stats-legend"><span>Pesas</span><span>Cardio</span></div>
    <div className="stats-day-detail" aria-live="polite">
      <div><strong>{initialUpper(fullDate.format(date(selected)))}</strong><span>{details}</span></div>
      {activity && <button type="button" onClick={() => openDay(selected)}>Ver sesión</button>}
    </div>
  </section>;
}

function Records({ exercises, catalog }) {
  const records = Object.entries(exercises).map(([id, item]) => ({id, ...item.record}))
    .sort((a, b) => b.date.localeCompare(a.date) || catalog[a.id].localeCompare(catalog[b.id]));
  return <section className="stats-section" aria-labelledby="records-title">
    <header className="stats-section-head"><h2 id="records-title">Récords personales</h2></header>
    {records.length ? <ul className="stats-records">{records.map(record => <li key={record.id}>
      <div><strong>{catalog[record.id]}</strong><span>{record.reps} reps</span></div>
      <div><strong>{kg(record.kg)}</strong><time dateTime={record.date}>{compactDate(record.date)}</time></div>
    </li>)}</ul> : <p className="stats-caption">Tus marcas aparecerán al registrar una serie con peso.</p>}
  </section>;
}

export function Statistics({ sessions, clocks = {}, catalog = exerciseNames, today, openDay }) {
  const summary = useMemo(() => summarizeSessions(sessions, catalog), [sessions, catalog]);
  const weeks = recentWeeks(summary.weeks, today);
  const metrics = overviewMetrics(summary.days, clocks, today);
  return <div className="editorial-stats">
    <h1 className="sr">Estadísticas</h1>
    <Overview metrics={metrics} volume={weeks.at(-1).kg}/>
    <WeeklyVolume weeks={weeks}/>
    <ExerciseProgress exercises={summary.exercises} catalog={catalog}/>
    <Calendar days={summary.days} today={today} openDay={openDay}/>
    <Records exercises={summary.exercises} catalog={catalog}/>
  </div>;
}
