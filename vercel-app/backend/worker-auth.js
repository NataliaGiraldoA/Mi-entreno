import { createHash } from "node:crypto";
import { accountEmail, accountEqual, accountHash, accountPassword, accountRandom } from "./password.mjs";
import { json, readJson, sameOrigin } from "./http.mjs";

const accountCookie = "__Host-mi-entreno";
const accountSessionSeconds = 14 * 24 * 60 * 60;
const accountDigest = value => createHash("sha256").update(value).digest("hex");

function accountSessionHash(request) {
  const cookie = request.headers.get("Cookie");
  const match = cookie && new RegExp("(?:^|;\\s*)" + accountCookie + "=([0-9a-f]{64})(?:;|$)").exec(cookie);
  return match ? accountDigest(match[1]) : null;
}

async function accountIdentity(request, db) {
  const hash = accountSessionHash(request);
  if (!hash) return null;
  return await db.prepare(`SELECT owner_id,email FROM personal_account
    WHERE id=1 AND EXISTS (SELECT 1 FROM personal_sessions WHERE token_hash=? AND expires_at>?)`).bind(hash, Date.now()).first();
}

async function accountExists(db) {
  return !!(await db.prepare("SELECT 1 AS ready FROM personal_account WHERE id=1").first());
}

export async function accountDataOwner(request, db) {
  const user = await accountIdentity(request, db);
  return user?.owner_id ?? null;
}

function accountResponse(payload, token = "", seconds = accountSessionSeconds) {
  const response = json(payload);
  response.headers.set("Set-Cookie", `${accountCookie}=${token}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Lax`);
  return response;
}

async function accountNewSession(db, email) {
  const now = Date.now();
  const token = accountRandom(32);
  await db.batch([
    db.prepare("DELETE FROM personal_sessions WHERE expires_at<=?").bind(now),
    db.prepare("INSERT INTO personal_sessions (token_hash,expires_at) VALUES (?,?)")
      .bind(accountDigest(token), now + accountSessionSeconds * 1000)
  ]);
  return accountResponse({ email }, token);
}

async function accountRateLimit(request, db) {
  const ip = request.headers.get("X-Forwarded-For")?.split(",")[0].trim() || "default";
  const now = Date.now();
  const [updated] = await db.batch([
    db.prepare(`INSERT INTO personal_login_attempts (ip_hash,expires_at,attempts) VALUES (?,?,1)
      ON CONFLICT (ip_hash) DO UPDATE SET
        attempts=CASE WHEN expires_at<=? THEN 1 ELSE min(attempts+1,9) END,
        expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END
      RETURNING attempts`).bind(accountDigest(ip), now + 10 * 60 * 1000, now, now),
    db.prepare(`DELETE FROM personal_login_attempts WHERE ip_hash IN (
      SELECT ip_hash FROM personal_login_attempts WHERE expires_at<=? LIMIT 30)`).bind(now)
  ]);
  return updated.results[0].attempts <= 8;
}

export async function accountRoute(request, db, path, origin) {
  const method = request.method;
  if (method === "GET" && path === "/api/auth/status") {
    const user = await accountIdentity(request, db);
    if (user) return json({ email: user.email });
    return json({ ready: await accountExists(db) });
  }
  if (method !== "POST") return json({ error: "Ruta no encontrada." }, 404);
  if (!sameOrigin(request, origin)) {
    return json({ error: "Abre Mi entreno para continuar." }, 403);
  }
  if (path === "/api/auth/logout") {
    const hash = accountSessionHash(request);
    if (hash) await db.prepare("DELETE FROM personal_sessions WHERE token_hash=?").bind(hash).run();
    return accountResponse({ signedOut: true }, "", 0);
  }
  if (path !== "/api/auth/login") return json({ error: "Ruta no encontrada." }, 404);
  const data = await readJson(request, 4096);
  const email = accountEmail(data?.email);
  const password = data?.password;
  if (!(await accountRateLimit(request, db))) {
    const response = json({ error: "Hubo varios intentos. Vuelve a intentarlo en 10 minutos." }, 429);
    response.headers.set("Retry-After", "600");
    return response;
  }
  const account = await db.prepare("SELECT email,salt,password_hash FROM personal_account WHERE id=1").first();
  if (!account || !email || !accountPassword(password)) return json({ error: "El correo o la contraseña son incorrectos." }, 401);
  const passwordMatches = accountEqual(accountHash(password, account.salt), account.password_hash);
  if (!passwordMatches || email !== account.email) return json({ error: "El correo o la contraseña son incorrectos." }, 401);
  return await accountNewSession(db, account.email);
}
