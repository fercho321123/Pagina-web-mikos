"use client";
import { useEffect, useState } from "react";

const STEPS = [
  { k: "NUEVO", t: "Recibido", d: "MIKOS ya tiene tu pedido." },
  { k: "CONFIRMADO", t: "Confirmado", d: "Lo aceptamos y vamos a prepararlo." },
  { k: "EN_PREPARACION", t: "En preparación", d: "Estamos cocinando tu pedido." },
  { k: "LISTO", t: "Listo", d: "Tu pedido está listo para salir." },
  { k: "DESPACHADO", t: "En camino", d: "Va hacia tu dirección." },
  { k: "ENTREGADO", t: "Entregado", d: "¡Buen provecho!" },
];

export default function Tracker({ token }: { token: string }) {
  const [o, setO] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch(`/api/public/track/${token}`, { cache: "no-store" });
        const d = await r.json();
        if (!alive) return;
        if (d.ok) { setO(d); setErr(""); } else setErr(d.error || "No encontramos ese pedido.");
      } catch { /* sigue intentando */ }
    };
    load();
    const t = setInterval(load, 8000);
    return () => { alive = false; clearInterval(t); };
  }, [token]);

  const idx = o ? STEPS.findIndex((s) => s.k === o.status) : -1;
  return (
    <main className="trk">
      <h1>MIKOS</h1>
      {err && !o && <p className="trk-msg">{err}</p>}
      {!o && !err && <p className="trk-msg">Buscando tu pedido…</p>}
      {o && (
        <>
          <p className="trk-code">PEDIDO <b>{o.code}</b></p>
          <p className="trk-hi">Hola {o.customerName}, {o.status === "CANCELADO" ? "tu pedido fue cancelado." : "así va tu pedido:"}</p>
          {o.status === "CANCELADO" ? (
            <p className="trk-msg">{o.cancelReason ? `Motivo: ${o.cancelReason}. ` : ""}Escríbenos por WhatsApp si tienes dudas.</p>
          ) : (
            <ol className="trk-steps">
              {STEPS.map((s, i) => (
                <li key={s.k} className={i < idx ? "done" : i === idx ? "now" : ""}>
                  <span className="dot">{i < idx ? "✓" : i + 1}</span>
                  <div><b>{s.t}</b>{i === idx && <small>{s.d}</small>}</div>
                </li>
              ))}
            </ol>
          )}
          <ul className="trk-items">
            {o.items.map((i: any, k: number) => <li key={k}><span>{i.label} · {i.name}{i.qty > 1 ? ` (x${i.qty})` : ""}</span><b>${i.total.toLocaleString("es-CO")}</b></li>)}
          </ul>
          <p className="trk-total">Total (con domicilio): <b>${o.total.toLocaleString("es-CO")}</b></p>
          <a className="trk-back" href="/">Volver a la carta</a>
        </>
      )}
    </main>
  );
}
