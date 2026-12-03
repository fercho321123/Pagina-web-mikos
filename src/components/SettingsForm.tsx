"use client";
import { useEffect, useState } from "react";
import { api, jsonHeaders, ring } from "./clientUtils";

export default function SettingsForm() {
  const [s, setS] = useState<any>(null);
  const [saved, setSaved] = useState("");
  const [paper, setPaper] = useState("80");
  useEffect(() => {
    api<any>("/api/admin/settings").then(({ data }) => { if (data.ok) setS(data.settings); });
    setPaper(localStorage.getItem("mikos-paper") || "80");
  }, []);
  if (!s) return <p className="muted">Cargando…</p>;

  const save = async () => {
    const { data } = await api<any>("/api/admin/settings", {
      method: "PUT", headers: jsonHeaders,
      body: JSON.stringify({ ...s, delivery_fee: s.delivery_fee === "" || s.delivery_fee === undefined ? null : Number(s.delivery_fee) }),
    });
    setSaved(data.ok ? "Guardado ✔" : data.error || "Error"); setTimeout(() => setSaved(""), 3000);
  };

  return (
    <div className="card-box settings">
      <label className="check"><input type="checkbox" checked={s.accepting_orders} onChange={(e) => setS({ ...s, accepting_orders: e.target.checked })} /> Recibiendo pedidos desde la carta web</label>
      <label>Mensaje cuando está en pausa<input value={s.closed_message} onChange={(e) => setS({ ...s, closed_message: e.target.value })} /></label>
      <label>Horario que ve el cliente<input value={s.schedule} placeholder="Lun a Dom · 5:00 pm a 10:00 pm" onChange={(e) => setS({ ...s, schedule: e.target.value })} /></label>
      <label>Valor del domicilio (COP). Vacío = “por confirmar”
        <input inputMode="numeric" value={s.delivery_fee ?? ""} placeholder="3000" onChange={(e) => setS({ ...s, delivery_fee: e.target.value.replace(/\D/g, "") })} />
      </label>
      <label className="check"><input type="checkbox" checked={s.auto_print} onChange={(e) => setS({ ...s, auto_print: e.target.checked })} /> Imprimir la tirilla automáticamente al aceptar un pedido</label>
      <button className="btn btn-primary" onClick={save}>Guardar cambios</button> {saved && <span className="ok">{saved}</span>}
      <hr />
      <h3>Este dispositivo</h3>
      <label>Ancho del papel de la impresora
        <select value={paper} onChange={(e) => { setPaper(e.target.value); localStorage.setItem("mikos-paper", e.target.value); }}>
          <option value="80">80 mm (estándar)</option><option value="58">58 mm</option>
        </select>
      </label>
      <button className="btn" onClick={() => { const c = new AudioContext(); c.resume().then(() => ring(c)); }}>🔔 Probar sonido</button>
    </div>
  );
}
