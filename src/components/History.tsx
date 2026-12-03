"use client";
import { useCallback, useEffect, useState } from "react";
import OrderItems from "./OrderItems";
import { api, printTicket } from "./clientUtils";
import { STATUS_LABEL, fmtDateTime, money, todayBogota } from "@/lib/format";

export default function History() {
  const [from, setFrom] = useState(todayBogota());
  const [to, setTo] = useState(todayBogota());
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<any>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [events, setEvents] = useState<any[]>([]);

  const load = useCallback(async () => {
    const p = new URLSearchParams({ from, to, status, search });
    const { data } = await api<any>(`/api/admin/history?${p}`);
    if (data.ok) setData(data);
  }, [from, to, status, search]);
  useEffect(() => { const h = setTimeout(load, 250); return () => clearTimeout(h); }, [load]);

  const toggle = async (id: string) => {
    if (open === id) return setOpen(null);
    setOpen(id); setEvents([]);
    const { data } = await api<any>(`/api/admin/orders/${id}`);
    if (data.ok) setEvents(data.events);
  };

  const sales = (data?.summary || []).filter((s: any) => s.status !== "CANCELADO").reduce((t: number, s: any) => t + s.amount, 0);
  const count = (data?.summary || []).filter((s: any) => s.status !== "CANCELADO").reduce((t: number, s: any) => t + s.n, 0);
  const cancelled = (data?.summary || []).find((s: any) => s.status === "CANCELADO")?.n || 0;

  const csv = () => {
    const rows = [["Código", "N° día", "Fecha", "Estado", "Cliente", "Teléfono", "Dirección", "Barrio", "Pago", "Total", "Origen"]];
    (data?.orders || []).forEach((o: any) => rows.push([o.code, o.dailyNo, fmtDateTime(o.createdAt), STATUS_LABEL[o.status], o.customerName, o.customerPhone, o.address, o.neighborhood, o.paymentMethod, o.total, o.source]));
    const body = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" }));
    a.download = `pedidos-mikos-${from}_${to}.csv`; a.click();
  };

  return (
    <div>
      <div className="filters">
        <label>Desde<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>Hasta<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label>Estado<select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="grow">Buscar<input placeholder="Código, nombre, teléfono o dirección" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <button className="btn" onClick={csv} disabled={!data?.orders?.length}>⬇ Excel (CSV)</button>
      </div>
      {data && (
        <div className="kpis">
          <div><small>Pedidos (sin cancelados)</small><b>{count}</b></div>
          <div><small>Ventas</small><b>{money(sales)}</b></div>
          <div><small>Ticket promedio</small><b>{money(count ? Math.round(sales / count) : 0)}</b></div>
          <div><small>Cancelados</small><b>{cancelled}</b></div>
        </div>
      )}
      <div className="h-list">
        {(data?.orders || []).map((o: any) => (
          <div key={o.id} className={`h-row st-${o.status}`}>
            <button className="h-head" onClick={() => toggle(o.id)}>
              <b>{o.code}</b><span>#{o.dailyNo}</span><span>{fmtDateTime(o.createdAt)}</span><span className="grow">{o.customerName} · {o.neighborhood}</span>
              <em>{STATUS_LABEL[o.status]}</em><b>{money(o.total)}</b>
            </button>
            {open === o.id && (
              <div className="h-body">
                <p>📞 {o.customerPhone} · 📍 {o.address}, {o.neighborhood}{o.reference ? ` (${o.reference})` : ""} · 💳 {o.paymentMethod}</p>
                <OrderItems items={o.items} />
                {o.orderNote && <div className="oi-note">📝 {o.orderNote}</div>}
                <h4>Bitácora</h4>
                <ul className="events">
                  {events.map((e, i) => <li key={i}><span>{fmtDateTime(e.at)}</span> <b>{e.actor}</b> {e.type === "estado" ? `${STATUS_LABEL[e.from_status]} → ${STATUS_LABEL[e.to_status]}` : e.type}{e.note ? ` · ${e.note}` : ""}</li>)}
                </ul>
                <button className="btn" onClick={() => printTicket(o.id)}>🖨 Reimprimir tirilla</button>
              </div>
            )}
          </div>
        ))}
        {data && data.orders.length === 0 && <p className="muted pad">No hay pedidos con esos filtros.</p>}
      </div>
    </div>
  );
}
