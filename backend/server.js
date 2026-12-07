import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { openDatabase } from "./database.js";
import { validBackup, validCardio, validDate, validSet } from "./validation.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const port = Number(process.env.MI_ENTRENO_PORT || 8761);
const host = "127.0.0.1";
const origin = `http://${host}:${port}`;
const db = openDatabase(join(process.env.MI_ENTRENO_DATA || join(root, "data"), "entrenamientos.sqlite"));
const assets = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/style.css", ["style.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/routine.js", ["routine.js", "text/javascript; charset=utf-8"]]
]);

function json(response, status, payload) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

async function body(request) {
  if (request.headers["content-type"]?.split(";")[0] !== "application/json") {
    throw Object.assign(new Error("Se esperaba un archivo o registro JSON."), { status: 415 });
  }
  const buffers = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 8 * 1024 * 1024) throw Object.assign(new Error("El archivo supera 8 MB."), { status: 413 });
    buffers.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(buffers).toString("utf8"));
  } catch {
    throw Object.assign(new Error("El JSON no se pudo leer."), { status: 400 });
  }
}

async function responseFor(request, response) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  if (request.headers.host !== `${host}:${port}` ||
      (request.headers.origin && request.headers.origin !== origin) ||
      request.headers["sec-fetch-site"] === "cross-site") {
    return json(response, 403, { error: "Esta aplicación solo acepta solicitudes locales." });
  }
  const path = new URL(request.url, origin).pathname;
  if (request.method === "GET" && path === "/api/health") return json(response, 200, { app: "mi-entreno" });
  if (request.method === "GET" && path === "/api/sessions") return json(response, 200, { sessions: db.sessions() });
  if (request.method === "POST" && path === "/api/backups") {
    const backup = await body(request);
    if (!validBackup(backup)) return json(response, 400, { error: "Elige un archivo JSON descargado desde Mi entreno." });
    return json(response, 200, { sessions: db.importBackup(backup) });
  }
  const setPath = path.match(/^\/api\/sessions\/([^/]+)\/sets\/([a-z-]+)\/(\d+)$/);
  if (request.method === "PUT" && setPath) {
    const [, date, id, index] = setPath;
    const set = await body(request);
    if (!validDate(date) || !validSet(id, Number(index), set)) return json(response, 400, { error: "Revisa el peso y las repeticiones." });
    db.saveSet(date, id, Number(index), set);
    return json(response, 200, { saved: true });
  }
  const cardioPath = path.match(/^\/api\/sessions\/([^/]+)\/cardio$/);
  if (request.method === "PUT" && cardioPath) {
    const [, date] = cardioPath;
    const cardio = await body(request);
    if (!validDate(date) || !validCardio(cardio)) return json(response, 400, { error: "Revisa los minutos de cardio." });
    db.saveCardio(date, cardio);
    return json(response, 200, { saved: true });
  }
  if (request.method === "GET" && assets.has(path)) {
    const [name, type] = assets.get(path);
    const bytes = await readFile(join(root, "frontend", name));
    response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
    return response.end(bytes);
  }
  return json(response, 404, { error: "Ruta no encontrada." });
}

function openBrowser() {
  if (process.platform !== "win32" || !process.argv.includes("--open")) return;
  const browser = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", origin], { detached: true, stdio: "ignore" });
  browser.on("error", () => console.log(`Abre ${origin} en tu navegador.`));
  browser.unref();
}

const server = createServer((request, response) => {
  responseFor(request, response).catch(error => {
    if (!error.status) console.error(error);
    if (!response.headersSent && !response.destroyed) {
      json(response, error.status || 500, { error: error.status ? error.message : "El servidor no pudo completar la operación." });
    }
  });
});

server.on("error", async error => {
  db.close();
  if (error.code === "EADDRINUSE" && process.argv.includes("--open")) {
    const running = await fetch(origin + "/api/health", { signal: AbortSignal.timeout(2000) })
      .then(response => response.json()).catch(() => null);
    if (running?.app === "mi-entreno") {
      openBrowser();
      return;
    }
  }
  console.error("Mi entreno no pudo iniciar:", error.message);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  console.log(`Mi entreno está en ${origin}. Mantén esta ventana abierta mientras entrenas.`);
  openBrowser();
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => db.close()));
}
