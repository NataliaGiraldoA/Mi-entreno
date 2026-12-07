import React, { useEffect, useState } from "react";

async function accountRequest(action, data) {
  const options = data === undefined ? {} :
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
  const result = await fetch("/api/auth/" + action, { ...options, cache: "no-store", redirect: "error" });
  if (!result.headers.get("Content-Type")?.includes("application/json")) {
    throw new Error("No se pudo conectar con Mi entreno. Intenta de nuevo.");
  }
  const response = await result.json();
  if (!result.ok) throw new Error(response.error);
  return response;
}

export function AccountGate({ children }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const latest = await accountRequest("status");
      setState(latest);
      setError("");
    } catch {
      setError("No pudimos verificar tu sesión. Reintenta cuando tengas conexión.");
    }
  }

  useEffect(() => {
    load();
    function checkVisibility() { if (document.visibilityState === "visible") load(); }
    window.addEventListener("mi-entreno-unauthorized", load);
    document.addEventListener("visibilitychange", checkVisibility);
    return () => {
      window.removeEventListener("mi-entreno-unauthorized", load);
      document.removeEventListener("visibilitychange", checkVisibility);
    };
  }, []);

  async function logout() {
    await accountRequest("logout", {});
    setState({ ready: true });
    setError("");
  }

  if (state?.email) return children(logout);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setBusy(true);
    setError("");
    try { setState(await accountRequest("login", { email, password })); }
    catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }

  return <main className="account-page">
    <div className="account-header"><span className="account-mark" aria-hidden="true"/><span>Mi entreno</span></div>
    <section className="account-panel" aria-labelledby="account-heading">
      <h1 id="account-heading">Iniciar sesión</h1>
      {state?.ready ? <form className="account-form" onSubmit={submit}>
        <label>Correo electrónico<input name="email" type="email" autoComplete="username" maxLength={254} required/></label>
        <label>Contraseña<input name="password" type="password" autoComplete="current-password" maxLength={256} required/></label>
        {error && <p className="account-error" role="alert">{error}</p>}
        <button className="body-cta" type="submit" disabled={busy}>{busy ? "Un momento…" : "Entrar"}</button>
      </form> : <>
        <p role={error ? "alert" : "status"}>{error || (state ? "El acceso está pendiente de configuración." : "Comprobando tu sesión…")}</p>
        {error && <button className="secondary" type="button" onClick={load}>Reintentar</button>}
      </>}
    </section>
  </main>;
}
