import { createClient } from "@libsql/client/web";
import { handleApi } from "../backend/app.mjs";
import { adaptDatabase, remoteDatabaseConfig } from "../backend/libsql.mjs";
import { json } from "../backend/http.mjs";

let database;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const route = url.pathname === "/api/mi-entreno"
      ? url.searchParams.get("route")
      : url.pathname.startsWith("/api/") ? url.pathname.slice(5) : null;
    if (!route || !/^[a-zA-Z0-9-]+(?:\/[a-zA-Z0-9-]+)*$/.test(route)) {
      return json({ error: "Ruta no encontrada." }, 404);
    }
    try {
      database ??= adaptDatabase(createClient(remoteDatabaseConfig(process.env)));
    } catch {
      return json({ error: "La base de datos de Mi entreno todavía no está configurada." }, 503);
    }
    return handleApi(request, database, "/api/" + route);
  }
};
