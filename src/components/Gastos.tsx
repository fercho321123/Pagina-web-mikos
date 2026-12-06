"use client";
import { useCallback, useEffect, useState } from "react";
import { api, jsonHeaders } from "./clientUtils";
import { money, todayBogota } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Gastos() {
  const t = todayBogota();
  const [from, setFrom] = useState(t.slice(0, 8) + "01"); const [to, setTo] = useState(t);
  const [pnl, setPnl] = useState<any>(null); const [ex, setEx] = useState<any>(null); const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([api<any>(`/api/admin/pnl?from=${from}&to=${to}`), api<any>(`/api/admin/expenses?from=${from}&to=${to}`)]);
    if (a.data.ok) setPnl(a.data); if (b.data.ok) setEx(b.data);
  }, [from, to]);
  useEffect(() => { load(); }, [load]);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 4000); };
  const preset = (k: "hoy" | "mes" | "7") => { const n = new Date(); if (k === "hoy") { setFrom(t); setTo(t); } else if (k === "mes") { setFrom(t.slice(0, 8) + "01"); setTo(t); } else { setFrom(new Date(n.getTime() - 6 * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Bogota" })); setTo(t); } };
  if (!pnl || !ex) return <p className="muted pad">Cargando…</p>;
  const T = pnl.totals;

  return (
    <div>
      {msg && <div className="toast">{msg}</div>}
      <div className="filters">
        <label>Desde<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>Hasta<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button className="btn" onClick={() => preset("hoy")}>Hoy</button><button className="btn" onClick={() => preset("7")}>7 días</button><button className="btn" onClick={() => preset("mes")}>Este mes</button>
      </div>
      <div className="kpis">
        <div><small>Ventas ({T.pedidos} pedidos)</small><b>{money(T.ventas)}</b></div>
        <div><small>− Costo de insumos</small><b>{money(T.costo)}</b></div>
        <div><small>− Gastos</small><b>{money(T.gastos)}</b></div>
        <div><small>− Pago a domiciliarios</small><b>{money(T.domi)}</b></div>
        <div><small>= Utilidad real</small><b className={T.utilidad >= 0 ? "ok" : "red"}>{money(T.utilidad)}</b></div>
      </div>
      {pnl.itemsWithoutCost > 0 && <div className="alert alert-amber">{pnl.itemsWithoutCost} insumo(s) vendidos no tienen costo por unidad: el costo de insumos está incompleto. Se llena al recibir compras (Compras) o editando el insumo en Inventario.</div>}

      <h3 className="muted">Estado de resultados por día</h3>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Día</th><th className="r">Pedidos</th><th className="r">Ventas</th><th className="r">Costo insumos</th><th className="r">Gastos</th><th className="r">Domiciliarios</th><th className="r">Utilidad</th></tr></thead><tbody>
        {pnl.rows.map((r: any) => <tr key={r.d}><td>{r.d}</td><td className="r">{r.pedidos}</td><td className="r">{money(r.ventas)}</td><td className="r">{money(r.costo)}</td><td className="r">{money(r.gastos)}</td><td className="r">{money(r.domi)}</td><td className={`r ${r.utilidad >= 0 ? "ok" : "red"}`}><b>{money(r.utilidad)}</b></td></tr>)}
      </tbody></table>{pnl.rows.length === 0 && <p className="muted pad">Sin movimiento en este rango.</p>}</div>

      <h3 className="muted" style={{ marginTop: 26 }}>Registrar gasto</h3>
      <form className="card-box inline-form" onSubmit={async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); const { data } = await api<any>("/api/admin/expenses", { method: "POST", headers: jsonHeaders, body: JSON.stringify(f) }); if (data.ok) { flash("Gasto registrado ✔"); e.currentTarget.reset(); load(); } else flash(data.error); }}>
        <input type="date" name="day" defaultValue={t} />
        <select name="category">{ex.categories.map((c: string) => <option key={c}>{c}</option>)}</select>
        <input name="description" placeholder="Detalle (ej. recibo de luz)" />
        <input name="amount" inputMode="numeric" placeholder="Valor" required />
        <select name="method">{ex.methods.map((m: string) => <option key={m}>{m}</option>)}</select>
        <button className="btn btn-primary">Guardar</button>
      </form>
      <p className="muted">Los gastos en efectivo registrados hoy salen de la caja abierta. El pago por entrega a domiciliarios se calcula solo desde Domicilios: no lo registres también aquí.</p>
      <div className="chips">{ex.byCat.map((c: any) => <span className="chip" key={c.category}>{c.category}: <b>{money(c.amount)}</b></span>)}</div>
      <div className="tbl-wrap" style={{ marginTop: 10 }}><table className="tbl"><tbody>
        {ex.rows.map((r: any) => <tr key={r.id}><td>{r.day}</td><td><b>{r.category}</b></td><td className="muted">{r.description}</td><td>{r.method}</td><td className="r">{money(r.amount)}</td>
          <td className="r"><button className="link danger" onClick={async () => { if (confirm("¿Borrar este gasto?")) { await api(`/api/admin/expenses?id=${r.id}`, { method: "DELETE" }); load(); } }}>Borrar</button></td></tr>)}</tbody></table>
        {ex.rows.length === 0 && <p className="muted pad">No hay gastos en este rango.</p>}</div>
    </div>
  );
}
