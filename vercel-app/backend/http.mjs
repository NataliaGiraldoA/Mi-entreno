export function json(payload, status = 200) {
  return Response.json(payload, { status, headers: {
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"
  } });
}

export function sameOrigin(request, origin) {
  return request.headers.get("Origin") === origin && request.headers.get("Sec-Fetch-Site") !== "cross-site";
}

export async function readJson(request, maxBytes) {
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
    throw Object.assign(new Error("Envía un archivo JSON."), { status: 415 });
  }
  if (!request.body) throw Object.assign(new Error("El JSON está vacío."), { status: 400 });
  const decoder = new TextDecoder();
  const reader = request.body.getReader();
  let count = 0;
  let body = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    count += value.byteLength;
    if (count > maxBytes) {
      await reader.cancel();
      throw Object.assign(new Error("El archivo supera el tamaño máximo."), { status: 413 });
    }
    body += decoder.decode(value, { stream: true });
  }
  try { return JSON.parse(body + decoder.decode()); }
  catch { throw Object.assign(new Error("El JSON no se pudo leer."), { status: 400 }); }
}
