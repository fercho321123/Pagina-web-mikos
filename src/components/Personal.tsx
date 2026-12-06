"use client";
import { useCallback, useEffect, useState } from "react";
import { api, jsonHeaders } from "./clientUtils";
import { fmtDateTime, money } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
const PERMS: [string, string, string][] = [
  ["Ver y mover pedidos, crear pedidos manuales, imprimir", "✔", "✔"], ["Inventario: entradas, mermas, conteo", "✔", "✔"], ["Marcar agotados y pausar pedidos", "✔", "✔"],
  ["Abrir/cerrar caja, cobros, domiciliarios", "✔", "✔"], ["Turnos propios", "✔", "✔"], ["Recetas y crear insumos", "—", "✔"], ["Compras, gastos y utilidad", "—", "✔"],
  ["Historial de ventas, clientes, reportes", "—", "✔"], ["Ajustes, empleados, zonas y domiciliarios (crear)", "—", "✔"],
];
export default function Personal() {
  const [d, setD] = useState<any>(null); const [msg, setMsg] = useState("");
  const load = useCallback(async () => { const { data } = await api<any>("/api/admin/shifts"); if (data.ok) setD(data); }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (action: string) => { const { data } = await api<any>("/api/admin/shifts", { method: "POST", headers: jsonHeaders, body: JSON.stringify({ action }) }); setMsg(data.ok ? "Listo ✔" : data.error); setTimeout(() => setMsg(""), 3000); load(); };
  if (!d) return <p className="muted pad">Cargando…</p>;
  return (
    <div>
      {msg && <div className="toast">{msg}</div>}
      <div className="card-box inline-form"><b>{d.me.name}</b>
        {d.mine ? <><span className="ok">Turno abierto desde {fmtDateTime(d.mine.clock_in)}</span><button className="btn btn-primary" onClick={() => act("out")}>Terminar turno</button></> : <><span className="muted">Sin turno abierto</span><button className="btn btn-primary" onClick={() => act("in")}>Iniciar turno</button></>}</div>
      {d.week.length > 0 && <><h3 className="muted">Horas de la semana</h3><div className="chips">{d.week.map((w: any) => <span key={w.user_name} className="chip">{w.user_name}: <b>{w.horas} h</b> ({w.turnos} turnos)</span>)}</div></>}
      <h3 className="muted" style={{ marginTop: 20 }}>Turnos</h3>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Persona</th><th>Entrada</th><th>Salida</th><th className="r">Horas</th></tr></thead><tbody>
        {d.shifts.map((s: any) => <tr key={s.id}><td><b>{s.user_name}</b></td><td>{fmtDateTime(s.clock_in)}</td><td>{s.clock_out ? fmtDateTime(s.clock_out) : <span className="ok">en turno</span>}</td><td className="r">{s.horas}</td></tr>)}</tbody></table>
        {d.shifts.length === 0 && <p className="muted pad">Sin turnos todavía.</p>}</div>
      <h3 className="muted" style={{ marginTop: 20 }}>Quién abrió y cerró caja</h3>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Apertura</th><th>Abrió</th><th>Cierre</th><th>Cerró</th><th className="r">Diferencia</th></tr></thead><tbody>
        {d.sessions.map((s: any) => <tr key={s.id}><td>{fmtDateTime(s.opened_at)}</td><td>{s.opened_by}</td><td>{s.closed_at ? fmtDateTime(s.closed_at) : <span className="ok">abierta</span>}</td><td>{s.closed_by || ""}</td><td className={`r ${s.difference ? "red" : ""}`}>{s.closed_at ? (s.difference ? money(s.difference) : "cuadra") : ""}</td></tr>)}</tbody></table></div>
      <h3 className="muted" style={{ marginTop: 20 }}>Permisos por rol</h3>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Función</th><th>Empleado</th><th>Dueño</th></tr></thead><tbody>{PERMS.map(([f, e, o]) => <tr key={f}><td>{f}</td><td className={e === "✔" ? "ok" : "muted"}>{e}</td><td className="ok">{o}</td></tr>)}</tbody></table></div>
      {d.me.role === "admin" && <p className="muted">Crea y desactiva empleados en <a href="/admin/empleados">Empleados</a>.</p>}
    </div>
  );
}
