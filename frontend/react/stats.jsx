import React, { useEffect, useMemo, useRef, useState } from "react";
import { calendarCells, exerciseNames, moveMonth, recentWeeks, summarizeSessions } from "./stats-data.js";

const numbers = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const shortDate = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "full", timeZone: "UTC" });
const monthDate = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });
const date = day => new Date(day + "T00:00:00Z");
const kg = amount => numbers.format(amount) + " kg";
const firstUpper = label => label.charAt(0).toLocaleUpperCase("es-CO") + label.slice(1);
const weekLabel = day => shortDate.formatToParts(date(day))
  .filter(part => part.type === "day" || part.type === "month")
  .map(part => part.value.replace(/\.$/, "")).join(" ");

function TrendChart({ points, selected, select }) {
  const canvas = useRef(null);

  useEffect(() => {
    const element = canvas.current;
    function draw() {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!width || !height) return;
      const ratio = window.devicePixelRatio || 1;
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      const ctx = element.getContext("2d");
      if (!ctx) return;
      ctx.scale(ratio, ratio);
      const left = 44, right = 13, top = 15, bottom = 23;
      const values = points.map(point => point.kg);
      const lo = Math.min(...values), hi = Math.max(...values);
      const padding = Math.max((hi - lo) / 4, hi / 10, 1);
      const floor = Math.max(0, lo - padding), ceiling = hi + padding;
      const x = index => points.length === 1 ? (left + width - right) / 2 :
        left + index * (width - left - right) / (points.length - 1);
      const y = value => height - bottom - (value - floor) / (ceiling - floor) * (height - bottom - top);
      ctx.font = '12px "Segoe UI", sans-serif';
      ctx.fillStyle = "#a5a3b5";
      ctx.strokeStyle = "#282835";
      ctx.lineWidth = 1;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (let index = 0; index < 3; index++) {
        const value = floor + (ceiling - floor) * index / 2;
        const line = y(value);
        ctx.beginPath();
        ctx.moveTo(left, line);
        ctx.lineTo(width - right, line);
        ctx.stroke();
        ctx.fillText(numbers.format(value), left - 7, line);
      }
      ctx.strokeStyle = "#a78bfa";
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.beginPath();
      points.forEach((point, index) => index === 0 ? ctx.moveTo(x(index), y(point.kg)) : ctx.lineTo(x(index), y(point.kg)));
      ctx.stroke();
      points.forEach((point, index) => {
        ctx.fillStyle = index === selected ? "#f5f3ff" : "#a78bfa";
        ctx.beginPath();
        ctx.arc(x(index), y(point.kg), index === selected ? 5 : 3, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = "#a5a3b5";
      ctx.textBaseline = "bottom";
      ctx.textAlign = points.length === 1 ? "center" : "left";
      ctx.fillText(shortDate.format(date(points[0].date)), x(0), height - 3);
      if (points.length > 1) {
        ctx.textAlign = "right";
        ctx.fillText(shortDate.format(date(points.at(-1).date)), x(points.length - 1), height - 3);
      }
    }
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    draw();
    return () => observer.disconnect();
  }, [points, selected]);

  return <canvas className="trend-chart" ref={canvas} role="img"
    aria-label={`Evolución del peso máximo en ${points.length} sesiones. Consulta los valores en la lista debajo de la gráfica.`}
    onClick={event => {
      const box = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - box.left - 44;
      const ratio = Math.max(0, Math.min(1, x / Math.max(1, box.width - 57)));
      select(Math.round(ratio * (points.length - 1)));
    }}/>;
}

function Progress({ exercises }) {
  const entries = Object.keys(exerciseNames);
  const [chosen, choose] = useState(() => entries.find(id => exercises[id]?.points.length) || entries[0]);
  const [point, pick] = useState(null);
  const points = useMemo(() => exercises[chosen]?.points.slice(-10) || [], [exercises, chosen]);
  const selected = point ?? points.length - 1;
  const focus = points[selected];
  return <section className="stat-card" aria-labelledby="progress-title">
    <h2 id="progress-title">Progreso por ejercicio</h2>
    <label className="stat-picker">Ejercicio
      <select value={chosen} onChange={event => { choose(event.target.value); pick(null); }}>
        {entries.map(id => <option key={id} value={id}>{exerciseNames[id]}</option>)}
      </select>
    </label>
    {focus ? <>
      <div className="stat-reading">
        <div><span>Peso máximo de la sesión</span><strong>{kg(focus.kg)}</strong></div>
        <span>{focus.reps} reps · {shortDate.format(date(focus.date))}</span>
      </div>
      <TrendChart points={points} selected={selected} select={pick}/>
      <details className="stat-detail">
        <summary>Ver {points.length === 1 ? "sesión" : `las últimas ${points.length} sesiones`}</summary>
        {points.map((item, index) => <button key={item.date} type="button" className="stat-session"
          aria-pressed={selected === index} onClick={() => pick(index)}>
          <span>{shortDate.format(date(item.date))}</span><strong>{kg(item.kg)} × {item.reps}</strong>
        </button>)}
      </details>
    </> : <p className="stat-empty">Completa una serie con peso registrado para ver el progreso de este ejercicio.</p>}
  </section>;
}

function WeeklyVolume({ volumes, today }) {
  const weeks = recentWeeks(volumes, today);
  const max = Math.max(1, ...weeks.map(item => item.kg));
  return <section className="stat-card" aria-labelledby="volume-title">
    <h2 id="volume-title">Volumen semanal</h2>
    <p className="stat-subtitle">Kg × repeticiones de las series completadas con peso.</p>
    <div className="stat-reading"><div><span>Esta semana</span><strong>{kg(weeks.at(-1).kg)}</strong></div></div>
    <ul className="volume-list">
      {weeks.map((item, index) => <li key={item.start} className={index === weeks.length - 1 ? "current-week" : undefined}>
        <span className="volume-date">{weekLabel(item.start)}</span>
        <progress value={item.kg} max={max} aria-label={`Semana del ${shortDate.format(date(item.start))}, ${kg(item.kg)}`}/>
        <strong>{numbers.format(item.kg)}</strong>
      </li>)}
    </ul>
  </section>;
}

function Records({ exercises }) {
  const records = Object.entries(exercises)
    .map(([id, item]) => ({ id, ...item.record }))
    .sort((a, b) => b.date.localeCompare(a.date) || exerciseNames[a.id].localeCompare(exerciseNames[b.id]));
  return <section className="stat-card" aria-labelledby="records-title">
    <h2 id="records-title">Récords personales</h2>
    {records.length ? <ul className="record-list">{records.map(item => <li key={item.id}>
      <div><strong>{exerciseNames[item.id]}</strong><span>{shortDate.format(date(item.date))} · {item.reps} reps</span></div>
      <strong>{kg(item.kg)}</strong>
    </li>)}</ul> : <p className="stat-empty">Tus marcas de peso aparecerán cuando completes series con carga registrada.</p>}
  </section>;
}

function Calendar({ days, today, openDay }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, select] = useState(today);
  const active = selected && days[selected];
  const cells = calendarCells(month);
  const total = cells.filter(day => day && days[day]).length;
  const describeActivity = item => [
    item.sets > 0 ? `${item.sets} ${item.sets === 1 ? "serie" : "series"}` : "",
    item.cardio > 0 ? `${item.cardio} min de cardio` : ""
  ].filter(Boolean);
  function changeMonth(offset) {
    const next = moveMonth(month, offset);
    setMonth(next);
    select(next === today.slice(0, 7) ? today : null);
  }
  return <section className="stat-card" aria-labelledby="calendar-title">
    <h2 id="calendar-title">Calendario de entrenamientos</h2>
    <div className="calendar-head">
      <button className="secondary" type="button" aria-label="Mes anterior" onClick={() => changeMonth(-1)}>‹</button>
      <div><strong className="month-name">{firstUpper(monthDate.format(date(month + "-01")))}</strong>
        <span>{total} {total === 1 ? "día con actividad" : "días con actividad"}</span></div>
      <button className="secondary" type="button" aria-label="Mes siguiente" onClick={() => changeMonth(1)}>›</button>
    </div>
    <div className="calendar-grid">
      {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map(label => <span key={label} className="weekday">{label}</span>)}
      {cells.map((day, index) => {
        if (!day) return <span key={`blank-${index}`} aria-hidden="true"/>;
        const item = days[day];
        return <button key={day} type="button" className="calendar-day" aria-pressed={selected === day}
          aria-current={day === today ? "date" : undefined}
          aria-label={`${fullDate.format(date(day))}, ${item ? describeActivity(item).join(", ") : "sin actividad"}`}
          onClick={() => select(day)}>
          <span>{Number(day.slice(-2))}</span>
          <span className="day-marks" aria-hidden="true">{item?.sets > 0 && <i className="weights-dot"/>}{item?.cardio > 0 && <i className="cardio-dot"/>}</span>
        </button>;
      })}
    </div>
    <div className="calendar-legend"><span><i className="weights-dot"/>Pesas</span><span><i className="cardio-dot"/>Cardio</span></div>
    {selected && <div className="calendar-detail">
      <strong>{firstUpper(fullDate.format(date(selected)))}</strong>
      {active ? <><span>{describeActivity(active).join(" · ")}</span>
        <button type="button" className="text-button" onClick={() => openDay(selected)}>Ver sesión</button></> : <span>Sin actividad registrada</span>}
    </div>}
  </section>;
}

export function Statistics({ sessions, today, openDay }) {
  const summary = useMemo(() => summarizeSessions(sessions), [sessions]);
  return <div className="statistics">
    <header className="stats-heading"><h1>Estadísticas</h1></header>
    <Progress exercises={summary.exercises}/>
    <WeeklyVolume volumes={summary.weeks} today={today}/>
    <Records exercises={summary.exercises}/>
    <Calendar days={summary.days} today={today} openDay={openDay}/>
  </div>;
}
