"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./clientUtils";
import { money, todayBogota } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
const DOW = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
function Bars({ rows, label, value, fmt }: { rows: any[]; label: (r: any) => string; value: (r: any) => number; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map(value));
  return <div className="bars">{rows.map((r, i) => <div className="bar" key={i}><span className="bl">{label(r)}</span><span className="bt"><i style={{ width: `${(value(r) / max) * 100}%` }} /></span><b>{fmt ? fmt(value(r)) : value(r)}</b></div>)}</div>;
}
export default function Reportes() {
  const t = todayBogota();
  const [from, setFrom] = useState(new Date(Date.now() - 29 * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Bogota" })); const [to, setTo] = useState(t);
  const [d, setD] = useState<any>(null);
  const load = useCallback(async () => { const { data } = await api<any>(`/api/admin/reports?from=${from}&to=${to}`); if (data.ok) setD(data); }, [from, to]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <p className="muted pad">Cargando…</p>;
  const hours = Array.from({ length: 24 }, (_, h) => d.hours.find((x: any) => x.hora === h) || { hora: h, pedidos: 0 }).filter((x) => x.pedidos > 0 || (x.hora >= 11 && x.hora <= 23));
  return (
    <div>
      <div className="filters"><label>Desde<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label>Hasta<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>
      <div className="kpis"><div><small>Pedidos vendidos</small><b>{d.totals.pedidos}</b></div><div><small>Ventas</small><b>{money(d.totals.ventas)}</b></div><div><small>Ticket promedio</small><b>{money(d.totals.pedidos ? Math.round(d.totals.ventas / d.totals.pedidos) : 0)}</b></div><div><small>Cancelados</small><b className={d.totals.cancelados ? "red" : ""}>{d.totals.cancelados}</b></div></div>
      <div className="rep-grid">
        <div className="card-box"><h3>Productos más vendidos</h3><Bars rows={d.products} label={(r) => r.producto} value={(r) => r.unidades} />{d.products.length === 0 && <p className="muted">Sin datos.</p>}</div>
        <div className="card-box"><h3>Ingredientes más pedidos</h3><Bars rows={d.ingredients} label={(r) => r.ingrediente} value={(r) => r.veces} /></div>
        <div className="card-box"><h3>Horas pico (pedidos por hora)</h3><Bars rows={hours} label={(r) => `${r.hora}:00`} value={(r) => r.pedidos} /></div>
        <div className="card-box"><h3>Pedidos por día de la semana</h3><Bars rows={d.dow} label={(r) => DOW[r.dia]} value={(r) => r.pedidos} /></div>
        <div className="card-box"><h3>Ventas por medio de pago</h3><Bars rows={d.methods} label={(r) => r.medio} value={(r) => r.valor} fmt={money} /></div>
        <div className="card-box"><h3>Cancelaciones por motivo</h3><Bars rows={d.cancels} label={(r) => r.motivo} value={(r) => r.pedidos} />{d.cancels.length === 0 && <p className="muted">Sin cancelaciones 🎉</p>}</div>
      </div>
    </div>
  );
}
