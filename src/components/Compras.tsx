"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, jsonHeaders } from "./clientUtils";
import { fmtDateTime, money } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString("es-CO");
export default function Compras() {
  const [d, setD] = useState<any>(null);
  const [tab, setTab] = useState<"orders" | "new" | "suppliers" | "prices">("orders");
  const [msg, setMsg] = useState("");
  const [draft, setDraft] = useState<{ itemId: string; qty: string; cost: string }[]>([]);
  const [supplier, setSupplier] = useState(""); const [note, setNote] = useState("");
  const [sf, setSf] = useState<any>(null);
  const [priceItem, setPriceItem] = useState(""); const [hist, setHist] = useState<any[]>([]);
  const [recv, setRecv] = useState<any>(null);

  const load = useCallback(async () => { const { data } = await api<any>("/api/admin/purchases"); if (data.ok) setD(data); }, []);
  useEffect(() => { load(); }, [load]);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 5000); };
  const post = async (body: any, ok?: string) => {
    const { data } = await api<any>("/api/admin/purchases", { method: "POST", headers: jsonHeaders, timeout: 20000, body: JSON.stringify(body) });
    if (data.ok) { if (ok) flash(ok); load(); return data; } flash(data.error || "No se pudo."); return null;
  };
  useEffect(() => { if (!priceItem) { setHist([]); return; } api<any>(`/api/admin/purchases?item=${priceItem}`).then(({ data }) => data.ok && setHist(data.history)); }, [priceItem]);
  const items = useMemo(() => d?.items || [], [d]);
  if (!d) return <p className="muted pad">Cargando compras…</p>;
  const itemOf = (id: any) => items.find((i: any) => String(i.id) === String(id));
  const draftTotal = draft.reduce((t, l) => t + (Number(l.qty) || 0) * (Number(l.cost) || 0), 0);

  const useSuggested = () => {
    setDraft(d.suggested.map((s: any) => ({ itemId: String(s.id), qty: String(s.qty), cost: s.unit_cost ? String(s.unit_cost) : "" })));
    setTab("new");
  };

  return (
    <div>
      {msg && <div className="toast">{msg}</div>}
      <div className="tabs">{([["orders", "🧾 Órdenes"], ["new", "➕ Nueva orden"], ["suppliers", "🏪 Proveedores"], ["prices", "📈 Historial de precios"]] as const).map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>

      {tab === "orders" && (
        <div>
          {recv && (
            <form className="card-box" onSubmit={async (e) => { e.preventDefault(); if (await post({ action: "po_receive", id: recv.id, method: recv.method, lines: recv.lines.map((l: any) => ({ lineId: l.id, qty: l.qty, unitCost: l.unit_cost })) }, "Compra recibida: inventario actualizado ✔")) setRecv(null); }}>
              <h3>Recibir orden #{recv.id} — confirma lo que llegó y el precio pagado</h3>
              {recv.lines.map((l: any, k: number) => (
                <div className="inline-form" key={l.id} style={{ marginBottom: 6 }}>
                  <b style={{ minWidth: 160 }}>{l.item}</b>
                  <input inputMode="decimal" value={l.qty} onChange={(e) => { const x = structuredClone(recv); x.lines[k].qty = e.target.value; setRecv(x); }} />
                  <span className="muted">{l.unit} a $</span>
                  <input inputMode="decimal" value={l.unit_cost} onChange={(e) => { const x = structuredClone(recv); x.lines[k].unit_cost = e.target.value; setRecv(x); }} />
                </div>))}
              <div className="inline-form"><label>Medio de pago<select value={recv.method} onChange={(e) => setRecv({ ...recv, method: e.target.value })}>{d.methods.map((m: string) => <option key={m}>{m}</option>)}</select></label>
                <button className="btn btn-primary">Confirmar recepción</button><button type="button" className="btn" onClick={() => setRecv(null)}>Cancelar</button></div>
              <p className="muted">Si pagas en Efectivo y la caja está abierta, el valor sale de la caja automáticamente.</p>
            </form>)}
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>#</th><th>Fecha</th><th>Proveedor</th><th>Insumos</th><th className="r">Total</th><th>Estado</th><th></th></tr></thead><tbody>
            {d.orders.map((p: any) => (
              <tr key={p.id}><td>{p.id}</td><td className="nowrap">{fmtDateTime(p.received_at || p.created_at)}</td><td>{p.supplier || "—"}</td>
                <td className="muted">{(p.lines || []).map((l: any) => `${l.item} ${fmt(l.qty)}${l.unit}`).join(", ")}</td><td className="r">{money(p.total)}</td>
                <td><span className={`pill-st ${p.status === "RECIBIDA" ? "good" : p.status === "PEDIDA" ? "warn" : "bad"}`}>{p.status === "RECIBIDA" ? "Recibida" : p.status === "PEDIDA" ? "Pedida" : "Cancelada"}</span></td>
                <td className="r nowrap">{p.status === "PEDIDA" && <><button className="link" onClick={() => setRecv({ id: p.id, method: "Efectivo", lines: p.lines.map((l: any) => ({ ...l })) })}>Recibir</button><button className="link danger" onClick={() => confirm("¿Cancelar la orden?") && post({ action: "po_cancel", id: p.id })}>Cancelar</button></>}</td></tr>))}
          </tbody></table>{d.orders.length === 0 && <p className="muted pad">Aún no hay órdenes de compra.</p>}</div>
        </div>)}

      {tab === "new" && (
        <div>
          <div className="card-box"><h3>Lista de compras sugerida ({d.suggested.length})</h3>
            <p className="muted">Insumos en o bajo su mínimo, o que no alcanzan para lo que se vendió en la última semana. Cantidad sugerida = lo necesario para llegar al doble del mínimo o cubrir una semana.</p>
            {d.suggested.length === 0 ? <p className="muted">Nada urgente por comprar. Define “stock mínimo” en Inventario para recibir sugerencias.</p> : (
              <><div className="tbl-wrap"><table className="tbl"><thead><tr><th>Insumo</th><th className="r">Hay</th><th className="r">Mínimo</th><th className="r">Usado 7 días</th><th className="r">Sugerido</th><th>Último proveedor</th></tr></thead><tbody>
                {d.suggested.map((s: any) => <tr key={s.id}><td><b>{s.name}</b></td><td className="r">{fmt(s.stock)} {s.unit}</td><td className="r">{fmt(s.min_stock)}</td><td className="r">{fmt(s.week_used)}</td><td className="r"><b>{fmt(s.qty)} {s.unit}</b></td><td className="muted">{s.last_supplier || "—"}</td></tr>)}</tbody></table></div>
              <button className="btn btn-primary" style={{ marginTop: 10 }} onClick={useSuggested}>Crear orden con lo sugerido</button></>)}
          </div>
          <div className="card-box"><h3>Orden de compra</h3>
            <div className="inline-form" style={{ marginBottom: 10 }}>
              <select value={supplier} onChange={(e) => setSupplier(e.target.value)}><option value="">Proveedor (opcional)…</option>{d.suppliers.filter((s: any) => s.active).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              <input placeholder="Nota" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            {draft.map((l, k) => (
              <div className="inline-form" key={k} style={{ marginBottom: 6 }}>
                <select value={l.itemId} onChange={(e) => { const x = [...draft]; x[k] = { ...l, itemId: e.target.value, cost: l.cost || String(itemOf(e.target.value)?.unit_cost || "") }; setDraft(x); }}>
                  <option value="">Insumo…</option>{items.map((i: any) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}</select>
                <input inputMode="decimal" placeholder="Cantidad" value={l.qty} onChange={(e) => { const x = [...draft]; x[k] = { ...l, qty: e.target.value }; setDraft(x); }} />
                <input inputMode="decimal" placeholder="Costo por unidad" value={l.cost} onChange={(e) => { const x = [...draft]; x[k] = { ...l, cost: e.target.value }; setDraft(x); }} />
                <button type="button" className="link danger" onClick={() => setDraft(draft.filter((_, j) => j !== k))}>Quitar</button>
              </div>))}
            <button className="btn" onClick={() => setDraft([...draft, { itemId: "", qty: "", cost: "" }])}>+ Agregar insumo</button>
            {draft.length > 0 && <p><b>Total estimado: {money(draftTotal)}</b></p>}
            <button className="btn btn-primary wide" disabled={!draft.length} onClick={async () => { const r = await post({ action: "po_create", supplierId: supplier || null, note, lines: draft.map((l) => ({ itemId: l.itemId, qty: l.qty, unitCost: l.cost })) }, "Orden creada ✔"); if (r) { setDraft([]); setNote(""); setTab("orders"); } }}>Guardar orden de compra</button>
          </div>
        </div>)}

      {tab === "suppliers" && (
        <div>
          <button className="btn" onClick={() => setSf({ name: "", phone: "", notes: "", active: true })}>+ Nuevo proveedor</button>
          {sf && <form className="card-box inline-form" style={{ marginTop: 10 }} onSubmit={async (e) => { e.preventDefault(); if (await post({ action: "supplier_save", ...sf }, "Guardado ✔")) setSf(null); }}>
            <input required placeholder="Nombre" value={sf.name} onChange={(e) => setSf({ ...sf, name: e.target.value })} />
            <input placeholder="Teléfono" value={sf.phone} onChange={(e) => setSf({ ...sf, phone: e.target.value })} />
            <input placeholder="Notas (qué vende, días de entrega…)" value={sf.notes} onChange={(e) => setSf({ ...sf, notes: e.target.value })} />
            <label className="check"><input type="checkbox" checked={sf.active} onChange={(e) => setSf({ ...sf, active: e.target.checked })} /> Activo</label>
            <button className="btn btn-primary">Guardar</button><button type="button" className="btn" onClick={() => setSf(null)}>Cancelar</button></form>}
          <div className="tbl-wrap" style={{ marginTop: 10 }}><table className="tbl"><tbody>{d.suppliers.map((s: any) => <tr key={s.id} className={s.active ? "" : "dim"}><td><b>{s.name}</b></td><td>{s.phone}</td><td className="muted">{s.notes}</td><td className="r"><button className="link" onClick={() => setSf({ ...s })}>Editar</button></td></tr>)}</tbody></table>
            {d.suppliers.length === 0 && <p className="muted pad">Sin proveedores todavía.</p>}</div>
        </div>)}

      {tab === "prices" && (
        <div>
          <label>Insumo<select value={priceItem} onChange={(e) => setPriceItem(e.target.value)}><option value="">Elige un insumo…</option>{items.map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
          {priceItem && <div className="tbl-wrap" style={{ marginTop: 10 }}><table className="tbl"><thead><tr><th>Fecha</th><th>Proveedor</th><th className="r">Cantidad</th><th className="r">Precio por unidad</th></tr></thead><tbody>
            {hist.map((h, i) => <tr key={i}><td>{fmtDateTime(h.received_at)}</td><td>{h.supplier || "—"}</td><td className="r">{fmt(h.qty)}</td><td className="r"><b>{money(h.unit_cost)}</b></td></tr>)}</tbody></table>
            {hist.length === 0 && <p className="muted pad">Todavía no hay compras recibidas de este insumo.</p>}</div>}
        </div>)}
    </div>
  );
}
