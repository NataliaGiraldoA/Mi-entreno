import React, { useId, useState } from "react";
import { repTarget } from "../training-flex.js";

const numeric = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });

function ExerciseFields({ submit, action }) {
  return <form className="exercise-fields" onSubmit={event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim();
    if (!name) return;
    submit({ id: "custom-" + crypto.randomUUID(), name, sets: Number(form.get("sets")), reps: Number(form.get("reps")), side: "" });
    event.currentTarget.reset();
  }}>
    <label>Nombre<input name="name" maxLength={80} required placeholder="Nombre del ejercicio"/></label>
    <label>Series<input name="sets" type="number" inputMode="numeric" min={1} max={40} defaultValue={3} required/></label>
    <label>Reps<input name="reps" type="number" inputMode="numeric" min={1} max={999} defaultValue={10} required/></label>
    <button className="body-cta" type="submit">{action}</button>
  </form>;
}

export function RoutineEditor({ dialog, title, exercises, onSave }) {
  const [draft, setDraft] = useState(exercises);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const heading = useId();
  function move(index, offset) {
    setDraft(current => {
      const items = [...current];
      [items[index], items[index + offset]] = [items[index + offset], items[index]];
      return items;
    });
  }
  async function save() {
    setBusy(true);
    setError("");
    try { await onSave(draft); dialog.current.close(); }
    catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="scrim" aria-labelledby={heading} onCancel={event => { if (busy) event.preventDefault(); }}>
    <section className="body-sheet flex-sheet">
      <header><h2 id={heading}>Editar rutina</h2><button type="button" disabled={busy} onClick={() => dialog.current.close()}>Cerrar</button></header>
      <p className="flex-meta">{title} · Plantilla semanal</p>
      <ol className="routine-order">{draft.map((item, index) => <li key={item.id}>
        <div><strong>{item.name}</strong><span>{item.sets} × {repTarget(item)}</span></div>
        <div className="routine-order-actions">
          <button type="button" disabled={busy || index === 0} aria-label={"Subir " + item.name} onClick={() => move(index, -1)}>↑</button>
          <button type="button" disabled={busy || index === draft.length - 1} aria-label={"Bajar " + item.name} onClick={() => move(index, 1)}>↓</button>
          <button type="button" disabled={busy} aria-label={"Quitar " + item.name} onClick={() => setDraft(list => list.filter(x => x.id !== item.id))}>×</button>
        </div>
      </li>)}</ol>
      {draft.length < 32 && !busy && <ExerciseFields action="+ Añadir a la plantilla" submit={item => setDraft(list => [...list, item])}/>}
      {error && <p className="body-error" role="alert">{error}</p>}
      <button type="button" className="body-cta flex-save" disabled={busy} onClick={save}>{busy ? "Guardando…" : "Guardar rutina"}</button>
    </section>
  </dialog>;
}

export function ExtraExercise({ dialog, onSave }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const heading = useId();
  async function save(item) {
    setBusy(true);
    setError("");
    try { await onSave(item); dialog.current.close(); }
    catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="scrim" aria-labelledby={heading} onCancel={event => { if (busy) event.preventDefault(); }}>
    <section className="body-sheet flex-sheet">
      <header><h2 id={heading}>Ejercicio extra</h2><button disabled={busy} type="button" onClick={() => dialog.current.close()}>Cerrar</button></header>
      <p className="flex-meta">Se añade a esta sesión.</p>
      {!busy && <ExerciseFields action="Añadir ejercicio" submit={save}/>}
      {busy && <p role="status">Guardando…</p>}
      {error && <p className="body-error" role="alert">{error}</p>}
    </section>
  </dialog>;
}

export function FinishSheet({ dialog, title, summary, dateLabel, formatTime, onFinish, error, busy }) {
  return <dialog ref={dialog} className="scrim" aria-labelledby="finish-heading" onCancel={event => { if (busy) event.preventDefault(); }}>
    <section className="body-sheet flex-sheet finish-sheet">
      <header><h2 id="finish-heading">Sesión completada</h2>
        <button type="button" disabled={busy} onClick={() => dialog.current.close()}>Volver</button></header>
      <p className="flex-meta">{title} · {dateLabel}</p>
      {summary && <>
        <dl className="finish-kpis">
          <div><dt>Duración</dt><dd>{formatTime(summary.duration)}</dd></div>
          <div><dt>Volumen</dt><dd>{numeric.format(summary.volume)} <small>kg</small></dd></div>
          <div><dt>Series</dt><dd>{summary.count} / {summary.planned}</dd></div>
        </dl>
        {summary.records.length > 0 && <ul className="pr-results">{summary.records.map(item => <li key={item.id}>
          <span>NUEVO PR</span><strong>{item.name}</strong><span>{numeric.format(item.kg)} kg</span>
        </li>)}</ul>}
      </>}
      {error && <p className="body-error" role="alert">{error}</p>}
      <button className="body-cta flex-save" type="button" disabled={busy || !summary} onClick={onFinish}>
        {busy ? "Guardando…" : "Guardar y finalizar"}
      </button>
    </section>
  </dialog>;
}
