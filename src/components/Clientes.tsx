"use client";
import { useCallback, useEffect, useState } from "react";
import { api, jsonHeaders } from "./clientUtils";
import { fmtDateTime, money } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Clientes() {
  const [d, setD] = useState<any>(null); const [q, setQ] = useState(""); const [filter, setFilter] = useState<"all" | "freq" | "sleep">("all");
  const [msg, setMsg] = useState(""); const [cf, setCf] = useState<any>(null); const [coupon, setCoupon] = useState("");
  const load = useCallback(async () => { const { data } = await api<any>("/api/admin/crm"); if (data.ok) setD(data); }, []);
  useEffect(() => { load(); }, [load]);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 4000); };
  if (!d) return <p className="muted pad">Cargando clientes…</p>;
  const rows = d.customers.filter((c: any) => (!q || c.nombre.toLowerCase().includes(q.toLowerCase()) || c.tel.includes(q)) && (filter === "all" || (filter === "freq" ? c.pedidos >= 3 : c.dias >= 30)));
  const wa = (c: any) => {
    const text = `Hola ${c.nombre.split(" ")[0]} 👋 te extrañamos en MIKOS 🌯. ${coupon ? `Hoy tienes el cupón ${coupon} para tu próximo pedido. ` : ""}¿Te animas a pedir? Entra a nuestra carta y arma tu burrito.`;
    return `https://wa.me/57${c.tel}?text=${encodeURIComponent(text)}`;
  };
  const post = async (b: any, ok: string) => { const { data } = await api<any>("/api/admin/crm", { method: "POST", headers: jsonHeaders, body: JSON.stringify(b) }); if (data.ok) { flash(ok); load(); return true; } flash(data.error); return false; };

  return (
    <div>
      {msg && <div className="toast">{msg}</div>}
      <div className="kpis"><div><small>Clientes</small><b>{d.customers.length}</b></div><div><small>Frecuentes (3+ pedidos)</small><b>{d.customers.filter((c: any) => c.pedidos >= 3).length}</b></div><div><small>Sin pedir hace 30+ días</small><b>{d.customers.filter((c: any) => c.dias >= 30).length}</b></div></div>
      <div className="filters"><label className="grow">Buscar<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o teléfono" /></label>
        <label>Mostrar<select value={filter} onChange={(e) => setFilter(e.target.value as any)}><option value="all">Todos</option><option value="freq">Frecuentes</option><option value="sleep">Dormidos (30+ días)</option></select></label>
        <label>Cupón a incluir en el mensaje<select value={coupon} onChange={(e) => setCoupon(e.target.value)}><option value="">Sin cupón</option>{d.coupons.filter((c: any) => c.active).map((c: any) => <option key={c.id}>{c.code}</option>)}</select></label></div>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Cliente</th><th>Barrio</th><th className="r">Pedidos</th><th className="r">Total gastado</th><th className="r">Ticket</th><th>Último pedido</th><th></th></tr></thead><tbody>
        {rows.map((c: any) => <tr key={c.tel}><td><b>{c.nombre}</b><br /><small className="muted">{c.tel}</small></td><td>{c.barrio}</td><td className="r">{c.pedidos}</td><td className="r">{money(c.gastado)}</td><td className="r">{money(c.ticket)}</td>
          <td>{fmtDateTime(c.ultimo)}<br /><small className={c.dias >= 30 ? "red" : "muted"}>hace {c.dias} día(s)</small></td><td className="r"><a className="btn" href={wa(c)} target="_blank" rel="noopener">💬 Recompra</a></td></tr>)}
      </tbody></table>{rows.length === 0 && <p className="muted pad">Sin clientes con esos filtros.</p>}</div>

      <h3 className="muted" style={{ marginTop: 26 }}>Cupones</h3>
      <p className="muted">Se aplican al crear un pedido desde el panel (campo “Cupón”). El descuento va sobre los productos, no sobre el domicilio.</p>
      <button className="btn" onClick={() => setCf({ code: "", kind: "percent", value: 10, min_total: 0, valid_until: "", max_uses: "" })}>+ Nuevo cupón</button>
      {cf && <form className="card-box inline-form" style={{ marginTop: 10 }} onSubmit={async (e) => { e.preventDefault(); if (await post({ action: "coupon_save", ...cf }, "Cupón creado ✔")) setCf(null); }}>
        <input required placeholder="CÓDIGO (ej. MIKOS10)" value={cf.code} onChange={(e) => setCf({ ...cf, code: e.target.value })} />
        <select value={cf.kind} onChange={(e) => setCf({ ...cf, kind: e.target.value })}><option value="percent">% de descuento</option><option value="fixed">$ de descuento</option></select>
        <input inputMode="numeric" placeholder="Valor" value={cf.value} onChange={(e) => setCf({ ...cf, value: e.target.value })} />
        <input inputMode="numeric" placeholder="Compra mínima" value={cf.min_total} onChange={(e) => setCf({ ...cf, min_total: e.target.value })} />
        <input type="date" value={cf.valid_until} onChange={(e) => setCf({ ...cf, valid_until: e.target.value })} title="Válido hasta" />
        <input inputMode="numeric" placeholder="Usos máximos" value={cf.max_uses} onChange={(e) => setCf({ ...cf, max_uses: e.target.value })} />
        <button className="btn btn-primary">Crear</button><button type="button" className="btn" onClick={() => setCf(null)}>Cancelar</button></form>}
      <div className="tbl-wrap" style={{ marginTop: 10 }}><table className="tbl"><tbody>{d.coupons.map((c: any) => (
        <tr key={c.id} className={c.active ? "" : "dim"}><td><b>{c.code}</b></td><td>{c.kind === "percent" ? `${c.value}%` : money(c.value)}</td><td className="muted">mín. {money(c.min_total)}{c.valid_until ? ` · hasta ${c.valid_until}` : ""}</td><td>{c.uses}{c.max_uses ? `/${c.max_uses}` : ""} usos</td>
          <td className="r"><button className="link" onClick={() => post({ action: "coupon_toggle", id: c.id, active: !c.active }, "Actualizado ✔")}>{c.active ? "Desactivar" : "Activar"}</button></td></tr>))}</tbody></table>
        {d.coupons.length === 0 && <p className="muted pad">Sin cupones.</p>}</div>
    </div>
  );
}
