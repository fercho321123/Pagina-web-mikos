"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { loadLegacy } from "@/lib/legacy";
import { api, jsonHeaders, printTicket } from "./clientUtils";
import { money } from "@/lib/format";

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export default function NewOrder() {
  const [fee, setFee] = useState<number | null | undefined>(undefined);
  const [autoPrint, setAutoPrint] = useState(false);
  useEffect(() => {
    api<any>("/api/admin/settings").then(({ data }) => { if (data.ok) { setFee(data.settings.delivery_fee); setAutoPrint(data.settings.auto_print); } });
  }, []);
  const L = useMemo(() => loadLegacy(fee === undefined ? {} : { deliveryFee: fee }), [fee]);
  const { MIKOS, MK } = L;

  const [tab, setTab] = useState<"burrito" | "tenders">("burrito");
  const [d, setD] = useState<any>(() => MK.blank());
  const [t, setT] = useState<any>(() => MK.tenders.blank());
  const [lines, setLines] = useState<any[]>([]);
  const [cust, setCust] = useState({ nombre: "", tel: "", dir: "", barrio: "", ref: "", pago: "Efectivo", pagaCon: "", notas: "" });
  const [sug, setSug] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [accept, setAccept] = useState(true);
  const [print, setPrint] = useState(true);
  const token = useRef(rid());

  // ---- burrito ----
  const setSize = (id: string) => setD((x: any) => {
    const nx = { ...x, size: id };
    MK.KEYS.forEach((g: string) => { nx.picks = { ...nx.picks, [g]: x.picks[g].slice(0, MK.limit(nx, g)) }; });
    return nx;
  });
  const pick = (g: string, n: string) => setD((x: any) => {
    const cur: string[] = x.picks[g], lim = MK.limit(x, g);
    if (cur.includes(n)) return { ...x, picks: { ...x.picks, [g]: cur.filter((v) => v !== n) } };
    if (lim === 1) return { ...x, picks: { ...x.picks, [g]: [n] } };
    if (cur.length >= lim) return x;
    return { ...x, picks: { ...x.picks, [g]: [...cur, n] } };
  });
  const addon = (k: string, dlt: number) => setD((x: any) => {
    const v = Math.max(0, Math.min(10, (x.addons[k] || 0) + dlt));
    const a = { ...x.addons }; if (v) a[k] = v; else delete a[k];
    return { ...x, addons: a };
  });
  const dErrs = MK.checkLineBurrito(d);
  const addBurrito = () => { if (dErrs.length) return; setLines((l) => [...l, { ...d, id: rid() }]); setD(MK.blank()); setErr(""); };

  // ---- tenders ----
  const sauce = (n: string) => setT((x: any) => {
    if (x.sauces.includes(n)) return { ...x, sauces: x.sauces.filter((v: string) => v !== n) };
    return x.sauces.length >= 2 ? x : { ...x, sauces: [...x.sauces, n] };
  });
  const cup = (n: string, dlt: number) => setT((x: any) => {
    const v = Math.max(0, Math.min(10, (x.cups[n] || 0) + dlt));
    const c = { ...x.cups }; if (v) c[n] = v; else delete c[n];
    return { ...x, cups: c };
  });
  const tErrs = MK.tenders.check(t);
  const addTenders = () => { if (tErrs.length) return; setLines((l) => [...l, { ...t, id: rid() }]); setT(MK.tenders.blank()); setErr(""); };

  const desc = (l: any) => l.kind === "tenders"
    ? `${MK.tenders.pkg(l.pkg).name} · ${l.sauces.join(", ")}${MK.tenders.cupList(l).length ? " · +vaso " + MK.tenders.cupList(l).map((c: any) => c.n).join(", ") : ""}`
    : `${MK.size(l.size).name} ${l.combo ? "Combo" : "Solo"} · ${MK.KEYS.flatMap((g: string) => l.picks[g]).join(", ")}${MK.addonList(l).length ? " · +" + MK.addonList(l).map((a: any) => a.n).join(", ") : ""}`;

  const totals = MK.totals(lines);

  // ---- cliente (autocompletar por teléfono / nombre) ----
  const setC = (k: string, v: string) => setCust((c) => ({ ...c, [k]: v }));
  useEffect(() => {
    const s = cust.tel.replace(/\D/g, "").length >= 4 ? cust.tel.replace(/\D/g, "") : cust.nombre.length >= 3 ? cust.nombre : "";
    if (!s) { setSug([]); return; }
    const h = setTimeout(async () => { const { data } = await api<any>(`/api/admin/customers?q=${encodeURIComponent(s)}`); setSug(data.customers || []); }, 300);
    return () => clearTimeout(h);
  }, [cust.tel, cust.nombre]);

  const submit = async () => {
    setErr("");
    if (!lines.length) return setErr("Agrega al menos un producto.");
    setBusy(true);
    try {
      const payload = lines.map(({ id, ...l }) => l);
      const { data } = await api<any>("/api/admin/orders", {
        method: "POST", headers: jsonHeaders, timeout: 15000,
        body: JSON.stringify({ clientToken: token.current, lines: payload, customer: cust, couponCode: coupon || undefined }),
      });
      if (!data.ok) { setErr(data.error || "No se pudo crear el pedido."); setBusy(false); return; }
      const o = data.order;
      if (accept) {
        await api(`/api/admin/orders/${o.id}`, { method: "PATCH", headers: jsonHeaders, body: JSON.stringify({ status: "CONFIRMADO", expectedFrom: "NUEVO" }) });
      }
      if (print) printTicket(o.id);
      setTimeout(() => { location.href = "/admin"; }, print ? 1800 : 100);
    } catch {
      setErr("Sin conexión. Si el pedido ya se guardó, no se duplicará al reintentar."); setBusy(false);
    }
  };

  const feeTxt = MIKOS.delivery?.fee == null ? "por confirmar" : money(MIKOS.delivery.fee);

  return (
    <div className="neworder">
      <div className="no-left">
        <div className="tabs">
          <button className={tab === "burrito" ? "on" : ""} onClick={() => setTab("burrito")}>🌯 Burrito</button>
          <button className={tab === "tenders" ? "on" : ""} onClick={() => setTab("tenders")}>🍗 Tenders</button>
        </div>

        {tab === "burrito" && (
          <div className="card-box">
            <h3>Tamaño</h3>
            <div className="opts">
              {MIKOS.sizes.map((s: any) => (
                <button key={s.id} className={`opt ${d.size === s.id ? "on" : ""}`} onClick={() => setSize(s.id)}>
                  <b>{s.name}</b><small>{money(s.priceSolo)} · combo {money(s.priceCombo)}</small>
                </button>
              ))}
            </div>
            <div className="opts">
              <button className={`opt ${!d.combo ? "on" : ""}`} onClick={() => setD({ ...d, combo: false, drink: null })}><b>Solo</b></button>
              <button className={`opt ${d.combo ? "on" : ""}`} onClick={() => setD({ ...d, combo: true })}><b>Combo</b><small>{MIKOS.comboNote}</small></button>
            </div>
            {d.combo && MIKOS.drinks?.length > 0 && (
              <select value={d.drink || ""} onChange={(e) => setD({ ...d, drink: e.target.value || null })}>
                <option value="">Gaseosa…</option>
                {MIKOS.drinks.map((x: string) => <option key={x}>{x}</option>)}
              </select>
            )}
            {MK.KEYS.map((g: string) => (
              <div key={g}>
                <h3>{MIKOS.groups[g].title} <small className={d.picks[g].length === MK.limit(d, g) ? "ok" : ""}>{d.picks[g].length}/{MK.limit(d, g)}</small></h3>
                <div className="chips">
                  {MIKOS.groups[g].items.map((it: any) => (
                    <button key={it.n} className={`chip ${d.picks[g].includes(it.n) ? "chip-on" : ""}`} onClick={() => pick(g, it.n)}>{it.n}</button>
                  ))}
                </div>
              </div>
            ))}
            <details>
              <summary>Extras (se cobran aparte)</summary>
              <div className="extras">
                {MK.ADDABLE.map((a: any) => (
                  <div key={a.key} className="extra"><span>{a.n} <small>+{money(a.price)}</small></span>
                    <span className="step"><button onClick={() => addon(a.key, -1)}>−</button><b>{d.addons[a.key] || 0}</b><button onClick={() => addon(a.key, 1)}>+</button></span>
                  </div>
                ))}
              </div>
            </details>
            <div className="row">
              <label>Cantidad
                <span className="step"><button onClick={() => setD({ ...d, qty: Math.max(1, d.qty - 1) })}>−</button><b>{d.qty}</b><button onClick={() => setD({ ...d, qty: Math.min(MIKOS.maxQty || 10, d.qty + 1) })}>+</button></span>
              </label>
              <label className="grow">Indicación especial<input value={d.note} maxLength={MIKOS.maxNote || 200} onChange={(e) => setD({ ...d, note: e.target.value })} placeholder="Ej: sin cebolla" /></label>
            </div>
            <button className="btn btn-primary wide" disabled={dErrs.length > 0} onClick={addBurrito}>
              Agregar burrito · {money(MK.priceBurrito(d).total)}
            </button>
            {dErrs.length > 0 && <p className="hint">{dErrs[0].msg}</p>}
          </div>
        )}

        {tab === "tenders" && (
          <div className="card-box">
            <h3>Paquete</h3>
            <div className="opts">
              {MIKOS.tenders.packages.map((p: any) => (
                <button key={p.id} className={`opt ${t.pkg === p.id ? "on" : ""}`} onClick={() => setT({ ...t, pkg: p.id })}><b>{p.name}</b><small>{money(p.price)}</small></button>
              ))}
            </div>
            <h3>Salsas incluidas <small className={t.sauces.length === 2 ? "ok" : ""}>{t.sauces.length}/2</small></h3>
            <div className="chips">
              {MIKOS.tenders.sauces.map((n: string) => <button key={n} className={`chip ${t.sauces.includes(n) ? "chip-on" : ""}`} onClick={() => sauce(n)}>{n}</button>)}
            </div>
            <h3>Salsa adicional <small>vaso 9 oz · +{money(MIKOS.tenders.sauceCupPrice)}</small></h3>
            <div className="extras">
              {MIKOS.tenders.sauces.map((n: string) => (
                <div key={n} className="extra"><span>{n}</span><span className="step"><button onClick={() => cup(n, -1)}>−</button><b>{t.cups[n] || 0}</b><button onClick={() => cup(n, 1)}>+</button></span></div>
              ))}
            </div>
            <div className="row">
              <label>Cantidad
                <span className="step"><button onClick={() => setT({ ...t, qty: Math.max(1, t.qty - 1) })}>−</button><b>{t.qty}</b><button onClick={() => setT({ ...t, qty: Math.min(MIKOS.maxQty || 10, t.qty + 1) })}>+</button></span>
              </label>
              <label className="grow">Indicación especial<input value={t.note} maxLength={MIKOS.maxNote || 200} onChange={(e) => setT({ ...t, note: e.target.value })} placeholder="Ej: bien crocantes" /></label>
            </div>
            <button className="btn btn-primary wide" disabled={tErrs.length > 0} onClick={addTenders}>Agregar tenders · {money(MK.tenders.price(t).total)}</button>
            {tErrs.length > 0 && <p className="hint">{tErrs[0].msg}</p>}
          </div>
        )}
      </div>

      <div className="no-right">
        <div className="card-box">
          <h3>Pedido</h3>
          {lines.length === 0 && <p className="muted">Aún no hay productos.</p>}
          {lines.map((l) => (
            <div className="line" key={l.id}>
              <div><b>{l.qty}× {l.kind === "tenders" ? "Tenders" : "Burrito"}</b><small>{desc(l)}</small>{l.note && <small className="red">⚠ {l.note}</small>}</div>
              <div className="r"><b>{money(MK.price(l).total)}</b><button className="link danger" onClick={() => setLines((x) => x.filter((y) => y.id !== l.id))}>Quitar</button></div>
            </div>
          ))}
          {lines.length > 0 && (
            <div className="tot">
              <div><span>Subtotal</span><span>{money(totals.base + totals.extras)}</span></div>
              <div><span>Domicilio ({feeTxt})</span><span>{totals.delivery == null ? "—" : money(totals.delivery)}</span></div>
              <div className="big"><span>Total</span><span>{money(totals.total)}</span></div>
            </div>
          )}
        </div>

        <div className="card-box">
          <h3>Cliente</h3>
          <div className="form">
            <label>Teléfono<input inputMode="tel" value={cust.tel} onChange={(e) => setC("tel", e.target.value)} placeholder="300 123 4567" autoComplete="off" /></label>
            <label>Nombre<input value={cust.nombre} onChange={(e) => setC("nombre", e.target.value)} autoComplete="off" /></label>
            {sug.length > 0 && (
              <div className="sug">
                {sug.map((s) => (
                  <button key={s.tel} className="link" onClick={() => { setCust((c) => ({ ...c, nombre: s.nombre, tel: s.tel, dir: s.dir, barrio: s.barrio, ref: s.ref, pago: s.pago || c.pago })); setSug([]); }}>
                    {s.nombre} · {s.tel} · {s.dir}
                  </button>
                ))}
              </div>
            )}
            <label>Dirección<input value={cust.dir} onChange={(e) => setC("dir", e.target.value)} /></label>
            <label>Barrio / vereda<input value={cust.barrio} onChange={(e) => setC("barrio", e.target.value)} /></label>
            <label>Referencia (opcional)<input value={cust.ref} onChange={(e) => setC("ref", e.target.value)} /></label>
            <label>Pago<select value={cust.pago} onChange={(e) => setC("pago", e.target.value)}>{MIKOS.pagos.map((p: string) => <option key={p}>{p}</option>)}</select></label>
            {MK.isCash(cust.pago) && <label>¿Con cuánto paga?<input inputMode="numeric" value={cust.pagaCon} onChange={(e) => setC("pagaCon", e.target.value)} placeholder="$50.000" /></label>}
            <label>Nota del pedido (opcional)<input value={cust.notas} maxLength={200} onChange={(e) => setC("notas", e.target.value)} /></label>
          </div>
          <label>Cupón de descuento (opcional)<input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="MIKOS10" /></label>
          <label className="check"><input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} /> Aceptar de una vez (pasa a “Confirmado”)</label>
          <label className="check"><input type="checkbox" checked={print} onChange={(e) => setPrint(e.target.checked)} /> Imprimir tirilla al crear</label>
          {err && <p className="err">{err}</p>}
          <button className="btn btn-primary wide" disabled={busy} onClick={submit}>{busy ? "Guardando…" : "Crear pedido"}</button>
        </div>
      </div>
    </div>
  );
}
