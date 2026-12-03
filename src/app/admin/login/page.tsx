"use client";
import { useState } from "react";

export default function Login() {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setErr("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
    const d = await r.json().catch(() => ({}));
    if (d.ok) { localStorage.setItem("mikos-name", String(f.name || "")); location.href = "/admin"; }
    else { setErr(d.error || "No se pudo entrar."); setBusy(false); }
  }
  return (
    <div className="login">
      <form onSubmit={submit}>
        <h1>MIKOS</h1>
        <p>Panel de pedidos</p>
        <label>Tu nombre (queda en el registro)<input name="name" placeholder="Ej: Caja, Cocina, Ana" maxLength={30} defaultValue="" /></label>
        <label>Clave<input name="password" type="password" required autoFocus autoComplete="current-password" /></label>
        {err && <p className="err">{err}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
      </form>
    </div>
  );
}
