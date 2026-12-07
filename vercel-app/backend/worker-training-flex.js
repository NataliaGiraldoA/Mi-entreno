import { completionRecord, flexCAS, flexUpsert, normalizedExercises } from "./flex-storage.js";
import { validDate } from "./validation.js";
import { json, readJson } from "./http.mjs";

export async function trainingFlexApi(request, db, owner, path) {
  if (request.method !== "PUT") return null;
  const template = /^\/api\/routine-templates\/([0-6])$/.exec(path);
  if (template) {
    const exercises = normalizedExercises((await readJson(request, 65536))?.exercises);
    if (!exercises) return json({ error: "Revisa los ejercicios de la plantilla." }, 400);
    await db.prepare(flexUpsert).bind(owner, "template", template[1], JSON.stringify(exercises)).run();
    return json({ exercises });
  }
  const layoutPath = /^\/api\/session-layouts\/([^/]+)$/.exec(path);
  if (layoutPath) {
    const input = await readJson(request, 131072);
    const exercises = normalizedExercises(input?.layout?.exercises, true);
    if (!validDate(layoutPath[1]) || !exercises) return json({ error: "Revisa la sesión." }, 400);
    const layout = { exercises };
    const result = await db.prepare(flexCAS).bind(owner, "layout", layoutPath[1], JSON.stringify(layout),
      JSON.stringify(input.previous ?? null)).run();
    if (!result.meta.changes) return json({ error: "La sesión cambió en otro dispositivo. Recarga para continuar." }, 409);
    return json({ layout });
  }
  const completionPath = /^\/api\/session-completions\/([^/]+)$/.exec(path);
  if (completionPath) {
    const completion = completionRecord(await readJson(request, 4096));
    if (!validDate(completionPath[1]) || !completion) return json({ error: "Revisa la duración de la sesión." }, 400);
    await db.prepare(flexUpsert).bind(owner, "completion", completionPath[1], JSON.stringify(completion)).run();
    return json({ completion });
  }
  return null;
}
