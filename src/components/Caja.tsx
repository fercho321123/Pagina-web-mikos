"use client";
import { useCallback, useEffect, useState } from "react";
import { api, jsonHeaders } from "./clientUtils";
import { fmtDateTime, money } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Caja() {
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => { const { data } = await api<any>("/api/admin/cash"); if (data.ok) setD(data); }, []);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 5000); };
  const post = async (body: any, ok?: string) => {
    const { data } = await api<any>("/api/admin/cash", { method: "POST", headers: jsonHeaders, body: JSON.stringify(body) });
    if (data.ok) { if (ok) flash(ok); load(); return data; } flash(data.error || "No se pudo."); return null;
  };
  if (!d) return <p className="muted pad">Cargando caja…</p>;
  const s = d.summary;

  return (
    <div>
      {msg && <div className="toast">{msg}</div>}
      {!d.session ? (
        <form className="card-box inline-form" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); await post({ action: "open", float: f.get("float") }, "Caja abierta ✔"); }}>
          <b>La caja está cerrada.</b>
          <input name="float" inputMode="numeric" placeholder="Base en efectivo con la que abres (ej. 50000)" required />
          <button className="btn btn-primary">Abrir caja</button>
        </form>
      ) : (
        <>
          <div className="kpis">
            <div><small>Base inicial</small><b>{money(s.opening)}</b></div>
            <div><small>Efectivo cobrado ({s.cashOrders} pedidos)</small><b>{money(s.cashSales)}</b></div>
            <div><small>Ingresos − egresos</small><b>{money(s.ingresos - s.egresos)}</b></div>
            <div><small>Debe haber en caja</small><b className="ok">{money(s.expected)}</b></div>
          </div>
          <p className="muted">Abierta por <b>{d.session.opened_by}</b> el {fmtDateTime(d.session.opened_at)}.
            {s.courierCashOrders > 0 && <> · <span className="red">Efectivo por rendir de domiciliarios: {money(s.courierCashPending)} ({s.courierCashOrders} pedidos)</span> → ve a <a href="/admin/domicilios">Domicilios</a>.</>}</p>

          <div className="card-box"><h3>Ventas por medio de pago (desde que abrió la caja)</h3>
            {s.byMethod.length === 0 ? <p className="muted">Aún no hay cobros.</p> : (
              <div className="chips">{s.byMethod.map((m: any) => <span key={m.method} className="chip">{m.method}: <b>{money(m.amount)}</b> ({m.n})</span>)}</div>)}
          </div>

          <form className="card-box inline-form" onSubmit={async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); const r = await post({ action: "move", ...f }, "Movimiento registrado ✔"); if (r) e.currentTarget.reset(); }}>
            <b>Registrar movimiento:</b>
            <select name="type"><option value="egreso">Sale dinero (egreso)</option><option value="ingreso">Entra dinero (ingreso)</option></select>
            <input name="concept" placeholder="Concepto (hielo, propina, cambio…)" required />
            <input name="amount" inputMode="numeric" placeholder="Valor" required />
            <button className="btn">Registrar</button>
          </form>

          {s.movements.length > 0 && (
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Hora</th><th>Concepto</th><th>Quién</th><th className="r">Valor</th></tr></thead><tbody>
              {s.movements.map((m: any) => <tr key={m.id}><td>{fmtDateTime(m.at)}</td><td>{m.concept}</td><td className="muted">{m.created_by}</td><td className={`r ${m.type === "egreso" ? "red" : "ok"}`}>{m.type === "egreso" ? "−" : "+"}{money(m.amount)}</td></tr>)}
            </tbody></table></div>)}

          <form className="card-box inline-form" onSubmit={async (e) => {
            e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as any;
            if (!confirm(`Vas a cerrar la caja. El sistema espera ${money(s.expected)}. ¿Confirmas el arqueo?`)) return;
            const r = await post({ action: "close", counted: f.counted, note: f.note });
            if (r) flash(r.difference === 0 ? "Caja cerrada: cuadra exacto ✔" : `Caja cerrada. Diferencia: ${money(r.difference)} (${r.difference > 0 ? "sobra" : "falta"})`);
          }}>
            <b>Cerrar caja (arqueo):</b>
            <input name="counted" inputMode="numeric" placeholder="Efectivo contado en caja" required />
            <input name="note" placeholder="Nota (opcional)" />
            <button className="btn btn-primary">Cerrar caja</button>
          </form>
        </>
      )}

      {d.unpaid.length > 0 && (
        <div className="card-box"><h3>Pedidos en ruta sin cobrar</h3>
          <div className="tbl-wrap"><table className="tbl"><tbody>{d.unpaid.map((o: any) => (
            <tr key={o.id}><td><b>{o.code}</b> {o.customer_name}</td><td className="r">{money(o.total)}</td>
              <td className="r"><select defaultValue="" onChange={async (e) => e.target.value && post({ action: "pay", orderId: o.id, method: e.target.value }, "Cobro registrado ✔")}>
                <option value="">Registrar cobro…</option>{d.methods.map((m: string) => <option key={m}>{m}</option>)}</select></td></tr>))}</tbody></table></div></div>)}

      <h3 className="muted">Cierres anteriores</h3>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Apertura</th><th>Abrió</th><th>Cierre</th><th>Cerró</th><th className="r">Esperado</th><th className="r">Contado</th><th className="r">Diferencia</th></tr></thead><tbody>
        {d.history.map((h: any) => <tr key={h.id}><td>{fmtDateTime(h.opened_at)}</td><td>{h.opened_by}</td><td>{fmtDateTime(h.closed_at)}</td><td>{h.closed_by}</td>
          <td className="r">{money(h.expected_cash)}</td><td className="r">{money(h.counted_cash)}</td><td className={`r ${h.difference === 0 ? "ok" : "red"}`}>{h.difference === 0 ? "cuadra" : money(h.difference)}</td></tr>)}
      </tbody></table>{d.history.length === 0 && <p className="muted pad">Sin cierres todavía.</p>}</div>
    </div>
  );
}
