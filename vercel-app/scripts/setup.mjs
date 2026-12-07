import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createClient } from "@libsql/client/web";
import { accountEmail, accountPassword } from "../backend/password.mjs";
import { remoteDatabaseConfig } from "../backend/libsql.mjs";
import { createAccount, databaseSummary, ensureSchema, importSQLite } from "./database.mjs";

function loadConfiguration() {
  if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
    try { process.loadEnvFile(".env.local"); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  return remoteDatabaseConfig(process.env);
}

async function promptCredentials() {
  if (!process.stdin.isTTY) throw new Error("Ejecuta la configuración en una terminal interactiva.");
  let hidden = false;
  const output = new Writable({ write(chunk, encoding, done) {
    if (hidden) done();
    else process.stdout.write(chunk, encoding, done);
  } });
  const terminal = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  async function askHidden(label) {
    process.stdout.write(label);
    hidden = true;
    try { return await terminal.question(""); }
    finally { hidden = false; process.stdout.write("\n"); }
  }
  try {
    const email = accountEmail(await terminal.question("Correo electrónico: "));
    const password = await askHidden("Contraseña (al menos 15 caracteres): ");
    const confirmation = await askHidden("Repite la contraseña: ");
    if (!email || !accountPassword(password) || password !== confirmation) {
      throw new Error("Verifica el correo, la longitud de la contraseña y que ambas contraseñas sean iguales.");
    }
    return { email, password };
  } finally {
    terminal.close();
  }
}

const [command, flag, source, ...extra] = process.argv.slice(2);
let client;
try {
  if (!["setup", "check"].includes(command) || extra.length ||
    (flag && (command !== "setup" || flag !== "--from-sqlite" || !source))) {
    throw new Error("Usa npm run db:setup, npm run db:check o npm run db:setup -- --from-sqlite ARCHIVO.");
  }
  client = createClient(loadConfiguration());
  if (command === "setup") {
    await ensureSchema(client);
    if (source) await importSQLite(client, source);
    if (!(await databaseSummary(client)).account) await createAccount(client, await promptCredentials());
  }
  console.table(await databaseSummary(client));
} catch (error) {
  console.error(error.code ? `Operación de base de datos fallida (${error.code}).` : error.message);
  process.exitCode = 1;
} finally {
  client?.close();
}
