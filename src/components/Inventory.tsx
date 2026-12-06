"use client";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { api, jsonHeaders } from "./clientUtils";
import { fmtDateTime, money } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
const TYPE_LABEL: Record<string, string> = { inicial: "Inicial", entrada: "Entrada", consumo: "Venta", devolucion: "Devolución", merma: "Merma", conteo: "Conteo", ajuste: "Ajuste" };
const fmt = (n: number) => (Math.round(n * 1000) / 1000).toLocaleString("es-CO", { maximumFractionDigits: 3 });

export default function Inventory() {
  const [d, setD] = useState<any>(null);
  const [tab, setTab] = useState<"stock" | "count" | "recipes" | "moves">("stock");
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const { data } = await api<any>("/api/admin/inventory");
    if (data.ok) setD(data);
  }, []);
  useEffect(() => { load(); }, [load]);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 4000); };
  if (!d) return <p className="muted pad">Cargando inventario…</p>;
  const owner = d.role === "admin";

  const alerts = d.items.filter((i: any) => i.active && ((i.min_stock > 0 && i.stock <= i.min_stock) || i.stock < 0)).length;
  const zero = d.items.filter((i: any) => i.active && i.stock <= 0).length;

  return (
    <div>
      <div className="kpis">
        <div><small>Insumos activos</small><b>{d.items.filter((i: any) => i.active).length}</b></div>
        <div><small>Queda poco (bajo mínimo)</small><b className={alerts ? "red" : ""}>{alerts}</b></div>
        <div><small>En cero o negativos</small><b className={zero ? "red" : ""}>{zero}</b></div>
        <div><small>Productos sin receta</small><b className={d.uncovered.length ? "red" : ""}>{d.uncovered.length}</b></div>
      </div>
      <div className="tabs">
        {([["stock", "📦 Existencias"], ["count", "📝 Conteo físico"], ["recipes", "🍳 Recetas"], ["moves", "🕘 Movimientos"]] as const).map(([k, l]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {msg && <div className="toast">{msg}</div>}
      {tab === "stock" && <Stock d={d} owner={owner} reload={load} flash={flash} />}
      {tab === "count" && <Count d={d} reload={load} flash={flash} />}
      {tab === "recipes" && <Recipes d={d} owner={owner} reload={load} flash={flash} />}
      {tab === "moves" && <Moves d={d} />}
    </div>
  );
}

// ---------------------------------------------------------------- Existencias
function Stock({ d, owner, reload, flash }: any) {
  const [q, setQ] = useState(""); const [cat, setCat] = useState(""); const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [act, setAct] = useState<{ id: number; type: "entrada" | "merma" } | null>(null);
  const [edit, setEdit] = useState<any>(null);
  const cats = useMemo(() => [...new Set(d.items.map((i: any) => i.category))] as string[], [d.items]);
  const rows = d.items.filter((i: any) =>
    (!q || i.name.toLowerCase().includes(q.toLowerCase())) && (!cat || i.category === cat) &&
    (!onlyAlerts || (i.min_stock > 0 && i.stock <= i.min_stock) || i.stock <= 0));

  const submit = async (e: React.FormEvent<HTMLFormElement>, id: number, type: string) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as any;
    const { data } = await api<any>("/api/admin/inventory/move", { method: "POST", headers: jsonHeaders, body: JSON.stringify({ itemId: id, type, qty: f.qty, note: f.note, unitCost: f.cost }) });
    if (data.ok) { setAct(null); flash("Registrado ✔"); reload(); } else flash(data.error || "No se pudo registrar.");
  };
  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = edit.id ? `/api/admin/inventory/items/${edit.id}` : "/api/admin/inventory/items";
    const { data } = await api<any>(url, { method: edit.id ? "PATCH" : "POST", headers: jsonHeaders, body: JSON.stringify(edit) });
    if (data.ok) { setEdit(null); flash("Guardado ✔"); reload(); } else flash(data.error || "No se pudo guardar.");
  };

  return (
    <div>
      <div className="filters">
        <label className="grow">Buscar<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej: tortillas" /></label>
        <label>Categoría<select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas</option>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={onlyAlerts} onChange={(e) => setOnlyAlerts(e.target.checked)} /> Solo alertas</label>
        {owner && <button className="btn btn-primary" onClick={() => setEdit({ name: "", category: cat || "Otros", unit: "und", min_stock: 0, stock: 0 })}>+ Nuevo insumo</button>}
      </div>

      {edit && (
        <form className="card-box form" onSubmit={saveEdit}>
          <h3>{edit.id ? "Editar insumo" : "Nuevo insumo"}</h3>
          <label>Nombre<input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
          <label>Categoría<input list="cats" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} /><datalist id="cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></label>
          <label>Unidad (lb, und, kg, bolsa…)<input value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })} /></label>
          <label>Stock mínimo (alerta de “queda poco”)<input inputMode="decimal" value={edit.min_stock ?? 0} onChange={(e) => setEdit({ ...edit, min_stock: e.target.value })} /></label>
          <label>Costo por unidad (opcional)<input inputMode="decimal" value={edit.unit_cost ?? ""} onChange={(e) => setEdit({ ...edit, unit_cost: e.target.value })} /></label>
          {!edit.id && <label>Existencias iniciales<input inputMode="decimal" value={edit.stock} onChange={(e) => setEdit({ ...edit, stock: e.target.value })} /></label>}
          {edit.id && <label className="check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Activo</label>}
          <div className="acts"><button className="btn btn-primary">Guardar</button><button type="button" className="btn" onClick={() => setEdit(null)}>Cancelar</button></div>
        </form>
      )}

      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Insumo</th><th>Categoría</th><th className="r">Existencias</th><th>Unidad</th><th className="r">Mínimo</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {rows.map((i: any) => {
              const st = i.stock < 0 ? ["Negativo", "bad"] : i.stock === 0 ? ["Agotado", "bad"] : i.min_stock > 0 && i.stock <= i.min_stock ? ["Queda poco", "warn"] : ["OK", "good"];
              return (
                <Fragment key={i.id}>
                  <tr className={i.active ? "" : "dim"}>
                    <td><b>{i.name}</b></td><td className="muted">{i.category}</td>
                    <td className="r"><b>{fmt(i.stock)}</b></td><td>{i.unit}</td><td className="r">{i.min_stock ? fmt(i.min_stock) : "—"}</td>
                    <td><span className={`pill-st ${st[1]}`}>{st[0]}</span></td>
                    <td className="r nowrap">
                      <button className="link" onClick={() => setAct({ id: i.id, type: "entrada" })}>+ Entrada</button>
                      <button className="link danger" onClick={() => setAct({ id: i.id, type: "merma" })}>Merma</button>
                      {owner && <button className="link" onClick={() => setEdit({ ...i })}>Editar</button>}
                    </td>
                  </tr>
                  {act && act.id === i.id && (
                    <tr><td colSpan={7}>
                      <form className="inline-form" onSubmit={(e) => submit(e, i.id, act.type)}>
                        <b>{act.type === "entrada" ? "Entrada / compra" : "Merma"} · {i.name}</b>
                        <input name="qty" required inputMode="decimal" placeholder={`Cantidad (${i.unit})`} autoFocus />
                        {act.type === "entrada" && <input name="cost" inputMode="decimal" placeholder={`Costo por ${i.unit} (opcional)`} />}
                        <input name="note" placeholder={act.type === "merma" ? "Motivo (obligatorio)" : "Nota / proveedor"} required={act.type === "merma"} />
                        <button className="btn btn-primary">Guardar</button><button type="button" className="btn" onClick={() => setAct(null)}>Cancelar</button>
                      </form>
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="muted pad">No hay insumos con esos filtros.</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Conteo físico
function Count({ d, reload, flash }: any) {
  const [vals, setVals] = useState<Record<number, string>>({});
  const [note, setNote] = useState("Conteo físico");
  const [busy, setBusy] = useState(false);
  const items = d.items.filter((i: any) => i.active);
  const typed = Object.entries(vals).filter(([, v]) => v !== "" && Number.isFinite(Number(v)));
  const diffs = typed.map(([id, v]) => ({ id: Number(id), diff: Number(v) - items.find((i: any) => i.id === Number(id))?.stock })).filter((x) => x.diff !== 0);

  const save = async () => {
    setBusy(true);
    const { data } = await api<any>("/api/admin/inventory/count", { method: "POST", headers: jsonHeaders, timeout: 20000, body: JSON.stringify({ note, counts: typed.map(([id, v]) => ({ itemId: Number(id), qty: Number(v) })) }) });
    setBusy(false);
    if (data.ok) { setVals({}); flash(`Conteo guardado: ${data.changed} ajuste(s)`); reload(); } else flash(data.error || "No se pudo guardar.");
  };

  return (
    <div>
      <p className="muted">Escribe lo que <b>realmente hay</b> de cada insumo (deja vacío lo que no cuentes). El sistema registra la diferencia como ajuste.</p>
      <div className="filters"><label className="grow">Nota del conteo<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn btn-primary" disabled={!typed.length || busy} onClick={save}>{busy ? "Guardando…" : `Guardar conteo (${typed.length})`}</button></div>
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th>Insumo</th><th className="r">En sistema</th><th className="r">Conteo real</th><th>Unidad</th><th className="r">Diferencia</th></tr></thead>
        <tbody>
          {items.map((i: any) => {
            const v = vals[i.id]; const diff = v !== undefined && v !== "" ? Number(v) - i.stock : null;
            return (
              <tr key={i.id}>
                <td><b>{i.name}</b> <small className="muted">{i.category}</small></td><td className="r">{fmt(i.stock)}</td>
                <td className="r"><input className="cnt" inputMode="decimal" value={v ?? ""} onChange={(e) => setVals({ ...vals, [i.id]: e.target.value.replace(",", ".") })} /></td>
                <td>{i.unit}</td>
                <td className={`r ${diff === null || diff === 0 ? "muted" : diff < 0 ? "red" : "ok"}`}>{diff === null ? "" : diff === 0 ? "igual" : (diff > 0 ? "+" : "") + fmt(diff)}</td>
              </tr>
            );
          })}
        </tbody></table></div>
      {diffs.length > 0 && <p className="hint">{diffs.length} insumo(s) con diferencia respecto al sistema.</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Recetas
function Recipes({ d, owner, reload, flash }: any) {
  const [f, setF] = useState({ trigger: "", size: "", itemId: "", qty: "" });
  const trig = d.catalog.triggers.find((t: any) => t.value === f.trigger);
  const label = (v: string) => d.catalog.triggers.find((t: any) => t.value === v)?.label || v;
  const itemOf = (id: number) => d.items.find((i: any) => i.id === id);
  const groups = [...new Set(d.catalog.triggers.map((t: any) => t.group))] as string[];

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data } = await api<any>("/api/admin/inventory/rules", { method: "POST", headers: jsonHeaders, body: JSON.stringify({ ...f, size: f.size || null, qty: f.qty.replace(",", ".") }) });
    if (data.ok) { setF({ ...f, itemId: "", qty: "" }); flash("Receta guardada ✔"); reload(); } else flash(data.error || "No se pudo guardar.");
  };
  const del = async (id: number) => { await api(`/api/admin/inventory/rules?id=${id}`, { method: "DELETE" }); reload(); };
  const toggleAuto = async (v: boolean) => { await api("/api/admin/inventory/settings", { method: "PUT", headers: jsonHeaders, body: JSON.stringify({ auto_unavailable: v }) }); reload(); };

  const byTrigger = new Map<string, any[]>();
  d.rules.forEach((r: any) => { if (!byTrigger.has(r.trigger)) byTrigger.set(r.trigger, []); byTrigger.get(r.trigger)!.push(r); });
  const order = new Map<string, number>(d.catalog.triggers.map((t: any, i: number) => [t.value, i]));

  return (
    <div>
      <p className="muted">Aquí defines <b>cuánto insumo gasta</b> cada cosa que vendes. Cuando aceptas un pedido, el sistema descuenta estas cantidades; si cancelas el pedido, las devuelve. La cantidad va en la <b>unidad del insumo</b> (ej. 0,19 lb de res).</p>
      {owner && (
        <label className="check card-box"><input type="checkbox" checked={d.auto_unavailable} onChange={(e) => toggleAuto(e.target.checked)} />
          Ocultar de la carta lo que se quede sin insumo (agotado automático; vuelve solo al registrar una entrada)</label>
      )}
      {d.uncovered.length > 0 && (
        <div className="card-box"><h3>Productos de la carta sin receta ({d.uncovered.length})</h3>
          <div className="chips">{d.uncovered.map((t: any) => <button key={t.value} className="chip" onClick={() => owner && setF({ ...f, trigger: t.value, size: "" })}>{t.label}</button>)}</div>
          {owner && <p className="hint">Toca uno para armarle la receta aquí abajo.</p>}
        </div>
      )}
      {owner && (
        <form className="card-box inline-form" onSubmit={save}>
          <select required value={f.trigger} onChange={(e) => setF({ ...f, trigger: e.target.value, size: "" })}>
            <option value="">¿Qué se vende?…</option>
            {groups.map((g) => <optgroup key={g} label={g}>{d.catalog.triggers.filter((t: any) => t.group === g).map((t: any) => <option key={t.value} value={t.value}>{t.label}</option>)}</optgroup>)}
          </select>
          {trig?.sizeScope && <select value={f.size} onChange={(e) => setF({ ...f, size: e.target.value })}><option value="">Todos los tamaños</option>{d.catalog.sizes.map((s: string) => <option key={s}>{s}</option>)}</select>}
          <select required value={f.itemId} onChange={(e) => setF({ ...f, itemId: e.target.value })}>
            <option value="">Gasta este insumo…</option>{d.items.filter((i: any) => i.active).map((i: any) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
          </select>
          <input required inputMode="decimal" placeholder={`Cantidad${f.itemId ? " (" + itemOf(Number(f.itemId))?.unit + ")" : ""}`} value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} />
          <button className="btn btn-primary">Guardar regla</button>
        </form>
      )}
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th>Cuando se vende…</th><th>Tamaño</th><th>Gasta</th><th className="r">Cantidad</th><th></th></tr></thead>
        <tbody>
          {[...byTrigger.entries()].sort((a, b) => (order.get(a[0]) ?? 999) - (order.get(b[0]) ?? 999)).flatMap(([t, rs]) =>
            rs.map((r: any, k: number) => (
              <tr key={r.id}>
                <td>{k === 0 ? <b>{label(t)}</b> : ""}</td><td>{r.size || "todos"}</td>
                <td>{itemOf(r.item_id)?.name}</td><td className="r">{fmt(r.qty)} {itemOf(r.item_id)?.unit}</td>
                <td className="r">{owner && <button className="link danger" onClick={() => del(r.id)}>Quitar</button>}</td>
              </tr>)))}
        </tbody></table>
        {d.rules.length === 0 && <p className="muted pad">Aún no hay recetas.</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Movimientos
function Moves({ d }: any) {
  return (
    <div className="tbl-wrap"><table className="tbl">
      <thead><tr><th>Fecha</th><th>Insumo</th><th>Tipo</th><th className="r">Cantidad</th><th className="r">Queda</th><th>Pedido</th><th>Quién / nota</th></tr></thead>
      <tbody>
        {d.movements.map((m: any) => (
          <tr key={m.id}><td className="nowrap">{fmtDateTime(m.at)}</td><td><b>{m.item}</b></td><td>{TYPE_LABEL[m.type]}</td>
            <td className={`r ${m.qty < 0 ? "red" : "ok"}`}>{m.qty > 0 ? "+" : ""}{fmt(m.qty)} {m.unit}</td><td className="r">{fmt(m.stock_after)}</td>
            <td>{m.order_code || ""}</td><td className="muted">{m.actor}{m.note ? ` · ${m.note}` : ""}</td></tr>
        ))}
      </tbody></table>
      {d.movements.length === 0 && <p className="muted pad">Sin movimientos todavía.</p>}
    </div>
  );
}
