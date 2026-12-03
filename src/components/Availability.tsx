"use client";
import { useEffect, useState } from "react";
import { api, jsonHeaders } from "./clientUtils";

export default function Availability() {
  const [catalog, setCatalog] = useState<{ title: string; items: string[] }[]>([]);
  const [gone, setGone] = useState<string[]>([]);
  useEffect(() => { api<any>("/api/admin/availability").then(({ data }) => { if (data.ok) { setCatalog(data.catalog); setGone(data.unavailable); } }); }, []);

  const set = async (name: string, available: boolean) => {
    setGone((g) => (available ? g.filter((x) => x !== name) : [...g, name]));
    const { data } = await api<any>("/api/admin/availability", { method: "PUT", headers: jsonHeaders, body: JSON.stringify({ name, available }) });
    if (data.ok) setGone(data.unavailable);
  };

  return (
    <div>
      <p className="muted">Apaga lo que se acabó: desaparece de la carta del cliente al instante (en unos segundos). Los pedidos manuales siempre se pueden crear.</p>
      {gone.length > 0 && <div className="alert alert-amber">Agotado ahora: {gone.join(", ")}</div>}
      {catalog.map((s) => (
        <section key={s.title} className="card-box">
          <h3>{s.title}</h3>
          <div className="av-grid">
            {s.items.map((n) => {
              const off = gone.includes(n);
              return (
                <button key={n} className={`av ${off ? "off" : "on"}`} onClick={() => set(n, off)}>
                  <span>{n}</span><b>{off ? "AGOTADO" : "Disponible"}</b>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
