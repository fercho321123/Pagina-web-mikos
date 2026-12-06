"use client";
import { useCallback, useEffect, useState } from "react";
import { api, jsonHeaders } from "./clientUtils";
import { money } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Domicilios({ owner }: { owner: boolean }) {
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [cf, setCf] = useState<any>(null); const [zf, setZf] = useState<any>(null);
  const load = useCallback(async () => { const { data } = await api<any>("/api/admin/delivery"); if (data.ok) setD(data); }, []);
  useEffect(() => { load(); }, [load]);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 5000); };
  const post = async (body: any, ok?: string) => {
    const { data } = await api<any>("/api/admin/delivery", { method: "POST", headers: jsonHeaders, body: JSON.stringify(body) });
    if (data.ok) { if (ok) flash(ok); load(); return data; } flash(data.error || "No se pudo."); return null;
  };
  if (!d) return <p className="muted pad">Cargando…</p>;

  return (
    <div>
      {msg && <div className="toast">{msg}</div>}
      <h3 className="muted">Domiciliarios</h3>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Nombre</th><th>Teléfono</th><th className="r">Pago por entrega</th><th className="r">En ruta</th><th className="r">Efectivo por rendir</th><th></th></tr></thead><tbody>
        {d.couriers.map((c: any) => (
          <tr key={c.id} className={c.active ? "" : "dim"}><td><b>{c.name}</b></td><td>{c.phone}</td><td className="r">{money(c.pay_per_delivery)}</td><td className="r">{c.en_ruta}</td>
            <td className={`r ${c.por_rendir > 0 ? "red" : ""}`}><b>{money(c.por_rendir)}</b></td>
            <td className="r nowrap">
              {c.por_rendir > 0 && <button className="link" onClick={async () => { if (confirm(`¿Recibiste ${money(c.por_rendir)} en efectivo de ${c.name}?`)) { const r = await post({ action: "settle", courierId: c.id }); if (r) flash(`Recibido ${money(r.amount)} (${r.orders} pedidos) ✔`); } }}>Recibir efectivo</button>}
              {owner && <button className="link" onClick={() => setCf({ ...c })}>Editar</button>}
            </td></tr>))}
      </tbody></table>{d.couriers.length === 0 && <p className="muted pad">Aún no hay domiciliarios.</p>}</div>
      {owner && <button className="btn" style={{ marginTop: 10 }} onClick={() => setCf({ name: "", phone: "", pay_per_delivery: 0, active: true })}>+ Nuevo domiciliario</button>}
      {cf && (
        <form className="card-box inline-form" onSubmit={async (e) => { e.preventDefault(); if (await post({ action: "courier_save", ...cf }, "Guardado ✔")) setCf(null); }}>
          <input required placeholder="Nombre" value={cf.name} onChange={(e) => setCf({ ...cf, name: e.target.value })} />
          <input placeholder="Teléfono" value={cf.phone} onChange={(e) => setCf({ ...cf, phone: e.target.value })} />
          <input inputMode="numeric" placeholder="Pago por entrega" value={cf.pay_per_delivery} onChange={(e) => setCf({ ...cf, pay_per_delivery: e.target.value })} />
          <label className="check"><input type="checkbox" checked={cf.active} onChange={(e) => setCf({ ...cf, active: e.target.checked })} /> Activo</label>
          <button className="btn btn-primary">Guardar</button><button type="button" className="btn" onClick={() => setCf(null)}>Cancelar</button>
        </form>)}

      {d.cashOrders.length > 0 && <p className="hint">Pedidos con efectivo en manos de domiciliarios: {d.cashOrders.map((o: any) => o.code).join(", ")}</p>}

      <h3 className="muted" style={{ marginTop: 26 }}>Zonas y valor del domicilio</h3>
      <p className="muted">En pedidos creados desde el panel, si el barrio coincide con una zona se cobra su valor de domicilio. La carta web usa el valor general de Ajustes.</p>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Barrio / zona</th><th className="r">Domicilio</th><th className="r">Tiempo estimado</th><th></th></tr></thead><tbody>
        {d.zones.map((z: any) => <tr key={z.id} className={z.active ? "" : "dim"}><td><b>{z.name}</b></td><td className="r">{money(z.fee)}</td><td className="r">{z.est_minutes} min</td>
          <td className="r">{owner && <><button className="link" onClick={() => setZf({ ...z })}>Editar</button><button className="link danger" onClick={() => confirm("¿Borrar la zona?") && post({ action: "zone_del", id: z.id })}>Borrar</button></>}</td></tr>)}
      </tbody></table>{d.zones.length === 0 && <p className="muted pad">Sin zonas.</p>}</div>
      {owner && <button className="btn" style={{ marginTop: 10 }} onClick={() => setZf({ name: "", fee: 3000, est_minutes: 30, active: true })}>+ Nueva zona</button>}
      {zf && (
        <form className="card-box inline-form" onSubmit={async (e) => { e.preventDefault(); if (await post({ action: "zone_save", ...zf }, "Guardado ✔")) setZf(null); }}>
          <input required placeholder="Barrio o zona" value={zf.name} onChange={(e) => setZf({ ...zf, name: e.target.value })} />
          <input inputMode="numeric" placeholder="Valor domicilio" value={zf.fee} onChange={(e) => setZf({ ...zf, fee: e.target.value })} />
          <input inputMode="numeric" placeholder="Minutos estimados" value={zf.est_minutes} onChange={(e) => setZf({ ...zf, est_minutes: e.target.value })} />
          <label className="check"><input type="checkbox" checked={zf.active} onChange={(e) => setZf({ ...zf, active: e.target.checked })} /> Activa</label>
          <button className="btn btn-primary">Guardar</button><button type="button" className="btn" onClick={() => setZf(null)}>Cancelar</button>
        </form>)}

      <h3 className="muted" style={{ marginTop: 26 }}>Tiempos de entrega (últimos 30 días)</h3>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Domiciliario</th><th className="r">Entregas</th><th className="r">Min. en ruta</th><th className="r">Min. totales</th></tr></thead><tbody>
        {d.byCourier.map((r: any) => <tr key={r.name}><td>{r.name}</td><td className="r">{r.entregas}</td><td className="r">{r.min_ruta ?? "—"}</td><td className="r">{r.min_total ?? "—"}</td></tr>)}</tbody></table>
        {d.byCourier.length === 0 && <p className="muted pad">Aún no hay entregas con domiciliario asignado.</p>}</div>
      <div className="tbl-wrap" style={{ marginTop: 10 }}><table className="tbl"><thead><tr><th>Barrio</th><th className="r">Entregas</th><th className="r">Min. totales (promedio)</th></tr></thead><tbody>
        {d.byZone.map((r: any) => <tr key={r.zona}><td>{r.zona}</td><td className="r">{r.entregas}</td><td className="r">{r.min_total ?? "—"}</td></tr>)}</tbody></table></div>
    </div>
  );
}
