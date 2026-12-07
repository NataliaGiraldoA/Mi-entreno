import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { bodyFields } from "../body-fields.js";

const number = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const deltaNumber = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2, signDisplay: "exceptZero" });
const short = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });
const localLabel = day => short.format(new Date(day + "T00:00:00Z")).replace(" de ", " ").replace(/\.$/, "");
const delta = (value, unit) => deltaNumber.format(value) + " " + unit;
const ranges = [{ label: "1M", months: 1 }, { label: "3M", months: 3 }, { label: "6M", months: 6 }, { label: "Todo", months: 0 }];

function since(today, months) {
  const date = new Date(today + "T00:00:00Z");
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() - months);
  const days = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(days, day));
  return date.toISOString().slice(0, 10);
}

function SeriesChart({ points, field, selectedId, select }) {
  const fillId = useId();
  if (!points.length) return <div className="body-chart-empty"><p>Sin registros en este rango</p></div>;
  const values = points.map(point => point.value);
  const lo = Math.min(...values), hi = Math.max(...values);
  const pad = Math.max((hi - lo) / 5, hi / 50, 0.1);
  const dates = points.map(point => Date.parse(point.date + "T00:00:00Z"));
  const span = dates.at(-1) - dates[0];
  const coords = points.map((point, index) => [
    points.length === 1 ? 160 : 8 + 304 * (span ? (dates[index] - dates[0]) / span : index / (points.length - 1)),
    114 - 100 * (point.value - lo + pad) / (hi - lo + 2 * pad)
  ]);
  const selected = points.findIndex(point => point.id === selectedId);
  const active = selected < 0 ? points.length - 1 : selected;
  const point = points[active];
  const path = coords.map(([x, y], index) => (index ? "L " : "M ") + x + " " + y).join(" ");
  const area = path + " L " + coords.at(-1)[0] + " 118 L " + coords[0][0] + " 118 Z";
  return <div className="body-chart">
    <div className="body-chart-reading" aria-live="polite"><strong>{number.format(point.value)} <small>{field.unit}</small></strong>
      <time dateTime={point.date}>{localLabel(point.date)}</time></div>
    <svg viewBox="0 0 320 123" preserveAspectRatio="none" aria-hidden="true"
      onClick={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width * 320;
        const nearest = coords.reduce((best, coord, i) => Math.abs(coord[0] - x) < Math.abs(coords[best][0] - x) ? i : best, active);
        select(points[nearest].id);
      }}>
      <defs><linearGradient id={fillId} x2="0" y2="1"><stop stopColor="#8b5cf6" stopOpacity=".28"/>
        <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0"/></linearGradient></defs>
      <path className="body-chart-grid" d="M0 19H320 M0 68H320 M0 118H320"/>
      {points.length > 1 && <path d={area} fill={"url(#" + fillId + ")"}/>}
      <path className="body-trend" d={path}/>
      <circle className="body-marker" cx={coords[active][0]} cy={coords[active][1]} r="4"/>
    </svg>
    <div className="body-chart-axis"><span>{localLabel(points[0].date)}</span>
      {points.length > 1 && <span>{localLabel(points.at(-1).date)}</span>}</div>
    <details className="body-data"><summary>Ver valores de la gráfica</summary>
      <ol>{points.map(item => <li key={item.id}><button type="button" aria-pressed={point.id === item.id}
        onClick={() => select(item.id)}><time dateTime={item.date}>{localLabel(item.date)}</time>
        <strong>{number.format(item.value)} {field.unit}</strong></button></li>)}</ol>
    </details>
  </div>;
}

export function MeasurementSheet({ dialog, latest, today, onSave }) {
  const [formKey, resetForm] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const title = useId();

  async function save(event) {
    event.preventDefault();
    if (locked.current) return;
    setError("");
    const form = new FormData(event.currentTarget);
    const entry = { date: form.get("date"), notes: form.get("notes") };
    for (const { key, label } of bodyFields) {
      const raw = String(form.get(key)).trim();
      const value = raw === "" ? null : /^\d+(?:[.,]\d+)?$/.test(raw) ? Number(raw.replace(",", ".")) : NaN;
      if (value !== null && (!Number.isFinite(value) || value <= 0 || value > 9999)) {
        setError("Revisa el valor de " + label.toLowerCase() + ".");
        return;
      }
      entry[key] = value;
    }
    if (!entry.notes.trim() && bodyFields.every(field => entry[field.key] === null)) {
      setError("Introduce una medida o una nota.");
      return;
    }
    locked.current = true;
    setBusy(true);
    try {
      await onSave(entry);
      dialog.current?.close();
      resetForm(key => key + 1);
    } catch (problem) {
      setError(problem.message || "No se pudo guardar. Inténtalo de nuevo.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="scrim body-dialog" aria-labelledby={title} onCancel={event => {
    if (locked.current) event.preventDefault();
  }}>
    <section className="body-sheet">
      <header><h2 id={title}>Registrar medidas</h2><button disabled={busy} type="button" aria-label="Cerrar registro"
        onClick={() => dialog.current.close()}>Cerrar</button></header>
      <form key={today + "-" + formKey} onSubmit={save}>
        <label className="body-date">Fecha<input name="date" type="date" defaultValue={today} max={today} required/></label>
        <div className="body-inputs">{bodyFields.map(field => <label key={field.key}>{field.label} <span>{field.unit}</span>
          <input name={field.key} inputMode="decimal" type="text" maxLength={15} autoComplete="off"
            placeholder={latest[field.key] == null ? "—" : number.format(latest[field.key])}/></label>)}</div>
        <label className="body-notes">Notas <span>Opcional</span><textarea name="notes" rows="2" maxLength={1000}/></label>
        {error && <p className="body-error" role="alert">{error}</p>}
        <button className="body-cta" disabled={busy} type="submit">{busy ? "Guardando…" : "Guardar registro"}</button>
      </form>
    </section>
  </dialog>;
}

export function useBodyMeasurements(request) {
  const [measurements, setMeasurements] = useState([]);
  const [status, setStatus] = useState("loading");
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    setStatus("loading");
    request("body-measurements")
      .then(({ measurements }) => { if (active) { setMeasurements(measurements); setStatus("ready"); } })
      .catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, [request, reload]);

  const chronology = useMemo(() =>
    [...measurements].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id), [measurements]);
  const trends = useMemo(() => Object.fromEntries(bodyFields.map(field => [field.key,
    chronology.filter(row => Number.isFinite(row[field.key])).map(row => ({ id: row.id, date: row.date, value: row[field.key] }))
  ])), [chronology]);
  const latest = Object.fromEntries(bodyFields.map(field => [field.key, trends[field.key].at(-1)?.value]));
  async function save(entry) {
    const { measurement } = await request("body-measurements", "POST", entry);
    setMeasurements(rows => [...rows, measurement]);
    setNotice("Medidas guardadas.");
  }
  return { measurements, status, chronology, trends, latest, notice, save, retry: () => setReload(value => value + 1) };
}

export function BodyProgress({ today, controller, onRegister, onSettings }) {
  const { status, chronology, trends } = controller;
  const [selectedField, setField] = useState("weight_kg");
  const [range, setRange] = useState(3);
  const [point, setPoint] = useState(null);
  const weights = trends.weight_kg;
  const weight = weights.at(-1);
  const weightChange = weights.length > 1 ? weight.value - weights.at(-2).value : null;
  const field = bodyFields.find(item => item.key === selectedField);
  const cutoff = range ? since(today, range) : "";
  const points = trends[field.key].filter(entry => entry.date >= cutoff);
  return <div className="body-screen">
    <header className="body-hero">
      <div><h1>Peso actual</h1><p className="body-current">{weight ? number.format(weight.value) : "—"} <small>kg</small></p>
        {weightChange !== null && <span className="body-delta" aria-label="Cambio frente al peso anterior">{delta(weightChange, "kg")}</span>}
      </div>
      <div className="body-header-actions">
        <button className="body-bell" type="button" aria-label="Configurar recordatorios" aria-haspopup="dialog" onClick={onSettings}>
          <span aria-hidden="true">🔔︎</span>
        </button>
        <button className="body-cta body-register" type="button" aria-haspopup="dialog" disabled={status !== "ready"}
          onClick={onRegister}>+ Registrar</button>
      </div>
    </header>
    {status === "loading" && <p className="body-empty" role="status">Cargando tus medidas…</p>}
    {status === "error" && <div className="body-empty" role="alert">No pudimos cargar tus medidas. <button type="button"
      onClick={controller.retry}>Reintentar</button></div>}
    {status === "ready" && <>
      <section className="body-section" aria-labelledby="evolution-title">
        <h2 id="evolution-title">Evolución</h2>
        <div className="body-metrics-nav" aria-label="Métrica de evolución">{bodyFields.map(item => <button type="button" key={item.key}
          aria-pressed={item.key === selectedField} onClick={() => {setField(item.key); setPoint(null);}}>{item.label}</button>)}</div>
        <div className="body-ranges" aria-label="Rango de fechas">{ranges.map(item => <button type="button" key={item.label}
          aria-pressed={item.months === range} onClick={() => {setRange(item.months); setPoint(null);}}>{item.label}</button>)}</div>
        <SeriesChart points={points} field={field} selectedId={point} select={setPoint}/>
      </section>
      <section className="body-section" aria-labelledby="current-measures">
        <h2 id="current-measures">Medidas actuales</h2>
        <p className="body-legend">Cambio desde la primera medición de cada zona.</p>
        <dl className="body-grid">{bodyFields.slice(1).map(item => {
          const readings = trends[item.key];
          const current = readings.at(-1);
          return <div key={item.key}><dt>{item.label}</dt>
            <dd>{current ? number.format(current.value) : "—"} <small>cm</small></dd>
            {readings.length > 1 && <dd className="body-measure-delta">{delta(current.value - readings[0].value, "cm")}</dd>}
          </div>;
        })}</dl>
      </section>
      {chronology.length > 0 && <details className="body-data">
        <summary>Registros recientes</summary><ul>{chronology.slice(-7).reverse().map(entry => <li key={entry.id}>
          <time dateTime={entry.date}>{localLabel(entry.date)}</time>
          <p>{bodyFields.filter(item => entry[item.key] != null).map(item =>
            item.label + " " + number.format(entry[item.key]) + " " + item.unit).join(" · ")}</p>
          {entry.notes && <p>{entry.notes}</p>}
        </li>)}</ul>
      </details>}
    </>}
  </div>;
}
